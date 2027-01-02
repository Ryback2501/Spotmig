import { expect, test } from '@playwright/test'

import {
  button,
  currentStep,
  DESTINATION_BUTTON,
  DOWNLOAD_BUTTON,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import { overflowingElements } from './page-parts.ts'
import { speedUpTime } from './time-parts.ts'

test.use({ viewport: { width: 320, height: 640 } })
test.setTimeout(60_000)

test('the demo works at 320 px and only with the keyboard', async ({ page }) => {
  await speedUpTime(page)
  await page.goto('./?demo')
  const focusedElement = page.locator(':focus')
  await expect(button(page, SOURCE_BUTTON)).toBeVisible()

  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText(SOURCE_BUTTON)
  expect(await overflowingElements(page)).toEqual([])
  await page.keyboard.press('Enter')
  await expect(focusedElement).toHaveText(DESTINATION_BUTTON)
  await page.keyboard.press('Enter')
  await expect(focusedElement).toHaveText(SNAPSHOT_BUTTON)
  expect(await overflowingElements(page)).toEqual([])
  await page.keyboard.press('Enter')

  await expect(currentStep(page)).toHaveText(['Snapshot'])
  await expect(focusedElement).toHaveRole('heading')
  await expect(page.getByText('9 / 9')).toBeVisible(SNAPSHOT_TIMEOUT)
  await expect(page.getByRole('listitem').filter({ hasText: 'Audiobooks' })).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText(REVIEW_BUTTON)
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText(DOWNLOAD_BUTTON)
  const downloadStart = page.waitForEvent('download')
  await page.keyboard.press('Enter')
  await downloadStart
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')

  await expect(currentStep(page)).toHaveText(['Review'])
  await expect(focusedElement).toHaveRole('heading')
})
