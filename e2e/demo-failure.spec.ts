import { expect, type Page, test } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  currentStep,
  SNAPSHOT_BUTTON,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import { languageButton } from './page-parts.ts'

async function breakStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.assign(IDBDatabase.prototype, {
      transaction: () => {
        throw new Error('the disk is full')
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

  await expect(page.getByRole('alert')).toContainText('Something went wrong')
  await expect(page.getByRole('alert')).toContainText('storage is blocked')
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

test('a snapshot that fails is reported', async ({ page }) => {
  await page.goto('./?demo')
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Road trip' })).toBeVisible()

  await breakStorage(page)

  await expect(page.getByRole('alert')).toContainText('the disk is full')
  await expect(currentStep(page)).toHaveText(['Snapshot'])
  await expect(page.getByRole('progressbar')).toHaveCount(0)
})
