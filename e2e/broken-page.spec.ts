import { expect, type Page, test } from '@playwright/test'

import { accessibilityProblems, keyboardProblems } from './accessibility-parts.ts'
import { button, SOURCE_BUTTON } from './demo-parts.ts'
import { layoutProblems } from './layout-parts.ts'
import { openButton } from './list-parts.ts'
import { openReview } from './review-parts.ts'

test.use({ viewport: { width: 320, height: 640 } })

async function openConnectStep(page: Page): Promise<void> {
  await page.goto('./?demo')
  await expect(button(page, SOURCE_BUTTON)).toBeVisible()
}

test('the page as it is has no problem', async ({ page }) => {
  await openConnectStep(page)

  expect(await layoutProblems(page)).toEqual([])
  expect(await accessibilityProblems(page)).toEqual([])
  expect(await keyboardProblems(page)).toEqual([])
})

test('a button 30 px high is named with the width of the page', async ({ page }) => {
  await openConnectStep(page)

  await button(page, SOURCE_BUTTON).evaluate((element) => {
    Object.assign(element.style, { minHeight: '0', height: '30px', padding: '0', width: '200px' })
  })

  expect(await layoutProblems(page)).toEqual([
    '320 px: button "Connect the source account" is 200 × 30 px, less than 44 × 44 px',
  ])
})

test('the same button is not a problem on a computer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openConnectStep(page)

  await button(page, SOURCE_BUTTON).evaluate((element) => {
    Object.assign(element.style, { minHeight: '0', height: '30px', padding: '0', width: '200px' })
  })

  expect(await layoutProblems(page)).toEqual([])
})

test('a button with something over its edge is named', async ({ page }) => {
  await openConnectStep(page)

  await button(page, SOURCE_BUTTON).evaluate((element) => {
    const cover = document.createElement('div')
    Object.assign(cover.style, { position: 'absolute', inset: '0 0 0 90%' })
    element.parentElement?.append(cover)
    Object.assign(element.parentElement?.style ?? {}, { position: 'relative' })
  })

  expect(await layoutProblems(page)).toEqual([
    '320 px: button "Connect the source account" is cut off or covered',
  ])
})

test('a button cut off by its surroundings is named', async ({ page }) => {
  await openConnectStep(page)

  await button(page, SOURCE_BUTTON).evaluate((element) => {
    const narrowBox = document.createElement('div')
    Object.assign(narrowBox.style, { height: '40px', overflow: 'clip' })
    element.replaceWith(narrowBox)
    narrowBox.append(element)
  })

  expect(await layoutProblems(page)).toEqual([
    '320 px: button "Connect the source account" is cut off or covered',
  ])
})

test('an element wider than the page is named', async ({ page }) => {
  await openConnectStep(page)

  await page.getByRole('heading', { name: 'Spotmig' }).evaluate((element) => {
    element.textContent = 'Spotmig'.repeat(40)
    element.style.whiteSpace = 'nowrap'
  })

  expect(await layoutProblems(page)).toContainEqual(
    expect.stringMatching(/^320 px: <h1.*> needs horizontal scrolling$/),
  )
})

test('an icon button without a name is named by its code', async ({ page }) => {
  await openReview(page)

  await openButton(page, 'Road trip').evaluate((element) => {
    element.removeAttribute('aria-label')
  })

  expect(await accessibilityProblems(page)).toEqual([
    expect.stringMatching(/^button-name: <button .*>$/),
  ])
})

test('grey text that is too dark is named', async ({ page }) => {
  await openConnectStep(page)

  await page.evaluate(() => {
    document.documentElement.style.setProperty('--secondary-text', '#555555')
  })

  expect(await accessibilityProblems(page)).toContainEqual(
    expect.stringMatching(/^color-contrast: <p.*>$/),
  )
})

test('a button that Tab passes by is named', async ({ page }) => {
  await openConnectStep(page)

  await button(page, SOURCE_BUTTON).evaluate((element) => {
    element.tabIndex = -1
  })

  expect(await keyboardProblems(page)).toEqual([
    'button "Connect the source account" is not reached with Tab',
  ])
})

test('a button that does not show its focus is named', async ({ page }) => {
  await openConnectStep(page)

  await button(page, SOURCE_BUTTON).evaluate((element) => {
    element.style.outline = 'none'
  })

  expect(await keyboardProblems(page)).toEqual([
    'button "Connect the source account" does not show its focus',
  ])
})
