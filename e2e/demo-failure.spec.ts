import { expect, type Page, test } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  currentStep,
  DOWNLOAD_BUTTON,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import { languageButton } from './page-parts.ts'
import { speedUpTime } from './time-parts.ts'

async function breakStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.assign(IDBDatabase.prototype, {
      transaction: () => {
        throw new DOMException('the disk is full', 'QuotaExceededError')
      },
    })
  })
}

test('a browser that refuses to store is reported, in both languages', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get: () => {
        throw new Error('storage is blocked')
      },
    })
  })
  await page.goto('./?demo')

  await expect(page.getByRole('alert')).toContainText('This browser cannot keep data')
  await expect(page.getByRole('alert')).toContainText('storage is blocked')
  await languageButton(page, 'Español').click()
  await expect(page.getByRole('alert')).toContainText('Este navegador no puede guardar datos')
})

test('another failure is reported as something that went wrong, in both languages', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(LockManager.prototype, {
      request: () => Promise.reject(new Error('the lock is broken')),
    })
  })
  await page.goto('./?demo')

  await expect(page.getByRole('alert')).toContainText('Something went wrong')
  await expect(page.getByRole('alert')).toContainText('the lock is broken')
  await languageButton(page, 'Español').click()
  await expect(page.getByRole('alert')).toContainText('Algo ha fallado')
})

test('an account that fails to connect is reported', async ({ page }) => {
  await page.goto('./?demo')
  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
  await breakStorage(page)

  await button(page, SOURCE_BUTTON).click()

  await expect(page.getByRole('alert')).toContainText('the disk is full')
  await expect(page.getByText('Connecting…')).toBeHidden()
})

test('a snapshot that can no longer be kept is paused', async ({ page }) => {
  await page.goto('./?demo')
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Road trip' })).toBeVisible()

  await breakStorage(page)

  await expect(page.getByText('Paused: the browser cannot keep data')).toBeVisible()
  await expect(currentStep(page)).toHaveText(['Snapshot'])
  await expect(page.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow', '0')
  await button(page, 'Resume').click()
  await expect(page.getByText('Paused: the browser cannot keep data')).toBeVisible()
  await expect(button(page, 'Resume')).toBeEnabled()
})

test('a download that fails keeps the finished snapshot on the page', async ({ page }) => {
  await speedUpTime(page)
  test.setTimeout(60_000)
  await page.goto('./?demo')
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(button(page, DOWNLOAD_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
  await breakStorage(page)

  await button(page, DOWNLOAD_BUTTON).click()

  await expect(page.getByText('could not be downloaded')).toContainText('the disk is full')
  await expect(page.getByText('9 / 9')).toBeVisible()
  await expect(button(page, REVIEW_BUTTON)).toBeEnabled()
})

test('an error from outside the app leaves the page as it is', async ({ page }) => {
  await page.goto('./?demo')
  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
  const outsideError = page.waitForEvent('pageerror')

  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('from an extension')
    })
  })
  await outsideError

  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
})
