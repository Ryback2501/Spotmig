import { expect, test } from '@playwright/test'

import { currentStep } from './demo-parts.ts'
import { openButton } from './list-parts.ts'
import { overflowingElements } from './page-parts.ts'
import {
  choice,
  likedOrder,
  openReview,
  planTotal,
  START_BUTTON,
  SUGGESTION_BUTTON,
} from './review-parts.ts'

test.use({ viewport: { width: 320, height: 640 } })

test('long names without spaces are not cut off at 320 px', async ({ page }) => {
  await openReview(page)

  await page.locator('main [dir="auto"], main p').evaluateAll((elements) => {
    for (const element of elements) {
      element.textContent = 'Artist_-_A_Long_Track_Name_(Official_Video)_320kbps.mp3'
    }
  })

  expect(await overflowingElements(page)).toEqual([])
})

test('the review works at 320 px and only with the keyboard', async ({ page }) => {
  await openReview(page)
  const focusedElement = page.locator(':focus')
  expect(await overflowingElements(page)).toEqual([])
  await expect(focusedElement).toHaveRole('heading')

  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText(SUGGESTION_BUTTON)
  await page.keyboard.press('Enter')
  await expect(planTotal(page)).toContainText('5 items')
  await page.keyboard.press('Tab')
  await expect(choice(page, 'My playlists')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(planTotal(page)).toContainText('267 items')
  await page.keyboard.press('Tab')
  await expect(choice(page, 'Road trip')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(planTotal(page)).toContainText('17 items')
  await choice(page, 'Liked Songs').press('Space')
  await choice(page, 'Audiobooks').focus()
  await page.keyboard.press('Tab')
  await expect(openButton(page, 'Audiobooks')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(likedOrder(page, 'Fast')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(likedOrder(page, 'Exact order')).toBeChecked()
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText(START_BUTTON)
  expect(await overflowingElements(page)).toEqual([])
  await page.keyboard.press('Enter')

  await expect(currentStep(page)).toHaveText(['Migrate'])
  await expect(focusedElement).toHaveRole('heading')
})
