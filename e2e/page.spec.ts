import { expect, type Locator, type Page, test } from '@playwright/test'

import {
  isGreen,
  languageButton,
  overflowingElements,
  PAGE_ADDRESS,
  shownColours,
  textLines,
} from './page-parts.ts'

const ENGLISH_STEPS = ['Setup', 'Connect', 'Snapshot', 'Review', 'Migrate', 'Result']
const SPANISH_STEPS = ['Preparación', 'Conexión', 'Lectura', 'Revisión', 'Migración', 'Resultado']
const ACCENT = 'rgb(71, 193, 255)'
const BLACK = 'rgb(0, 0, 0)'

function stepItems(page: Page): Locator {
  return page.getByRole('list', { name: /^(Steps|Pasos)$/ }).getByRole('listitem')
}

test.describe('with a browser that prefers Mexican Spanish', () => {
  test.use({ locale: 'es-MX' })

  test('the first visit is in Spanish', async ({ page }) => {
    await page.goto('./')

    await expect(stepItems(page)).toHaveText(SPANISH_STEPS)
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page).toHaveTitle('Spotmig: copia tu biblioteca de Spotify')
    await expect(page.getByText('no está afiliada a Spotify')).toBeVisible()
  })
})

test.describe('with a browser that prefers French', () => {
  test.use({ locale: 'fr-FR' })

  test('the first visit is in English', async ({ page }) => {
    await page.goto('./')

    await expect(stepItems(page)).toHaveText(ENGLISH_STEPS)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page).toHaveTitle('Spotmig: copy your Spotify library')
    await expect(page.getByText('not affiliated with Spotify')).toBeVisible()
  })
})

test('the page marks the current step', async ({ page }) => {
  await page.goto('./')

  await expect(page.getByRole('list', { name: 'Steps' })).toBeVisible()
  await expect(page.locator('[aria-current="step"]')).toHaveText(['Setup'])
})

test('the other language changes every text at once, without a reload', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('textbox')).toBeVisible()
  const englishLines = await textLines(page)
  await page.evaluate(() => document.body.setAttribute('data-same-page', ''))

  await languageButton(page, 'Español').click()

  await expect(stepItems(page)).toHaveText(SPANISH_STEPS)
  await expect(page.getByRole('list', { name: 'Pasos' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Idioma' })).toBeVisible()
  await expect(page).toHaveTitle('Spotmig: copia tu biblioteca de Spotify')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(languageButton(page, 'Español')).toHaveAttribute('aria-pressed', 'true')
  await expect(languageButton(page, 'English')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('body')).toHaveAttribute('data-same-page')
  const spanishLines = await textLines(page)
  expect(spanishLines).toHaveLength(englishLines.length)
  expect(spanishLines.filter((line) => englishLines.includes(line))).toEqual([PAGE_ADDRESS])
})

test('a reload keeps the chosen language', async ({ page }) => {
  await page.goto('./')
  await languageButton(page, 'Español').click()

  await page.reload()

  await expect(stepItems(page)).toHaveText(SPANISH_STEPS)
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ 'spotmig:language': 'es' })
})

test('the languages can be switched when the browser refuses to store', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('storage is blocked', 'SecurityError')
      },
    })
  })
  await page.goto('./')

  await languageButton(page, 'Español').click()

  await expect(stepItems(page)).toHaveText(SPANISH_STEPS)
})

test('the Tab key reaches every control, shows where it is, and Enter uses it', async ({
  page,
}) => {
  await page.goto('./')
  const focusedElement = page.locator(':focus-visible')

  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText('Español')
  await expect(focusedElement).toHaveCSS('outline', `3px solid ${ACCENT}`)
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(focusedElement).toHaveText('Español')
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText('English')
  await expect(focusedElement).toHaveCSS('outline', `3px solid ${ACCENT}`)
  const controls = page.locator('a, button, input, select, [tabindex]')
  await expect(controls.filter({ visible: true })).toHaveCount(6)
})

for (const width of [320, 390, 768, 1440]) {
  for (const name of ['Español', 'English'] as const) {
    test(`nothing is cut off at ${width} px in ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 })
      await page.goto('./')

      await languageButton(page, name).click()

      expect(await overflowingElements(page)).toEqual([])
      const smallestSide = await languageButton(page, name).evaluate((button) =>
        Math.min(button.clientWidth, button.clientHeight),
      )
      expect(smallestSide).toBeGreaterThanOrEqual(44)
    })
  }
}

test('the page is black with a blue accent, and has no green', async ({ page }) => {
  await page.goto('./')

  await expect(page.locator('body')).toHaveCSS('background-color', BLACK)
  await expect(languageButton(page, 'English')).toHaveCSS('background-color', ACCENT)
  await expect(languageButton(page, 'English')).toHaveCSS('color', BLACK)
  const colours = await shownColours(page)
  expect(colours).toContain(ACCENT)
  expect(colours.filter(isGreen)).toEqual([])
})
