import { expect, type Locator, type Page, test } from '@playwright/test'

import { button, currentStep, SOURCE_BUTTON } from './demo-parts.ts'
import {
  isGreen,
  languageButton,
  overflowingElements,
  PAGE_ADDRESS,
  shownColours,
} from './page-parts.ts'

const CLIENT_ID = '0123456789abcdef0123456789abcdef'
const OTHER_CLIENT_ID = 'fedcba9876543210fedcba9876543210'
const PHONE = { width: 320, height: 640 }
const CLIPBOARD_PERMISSIONS = {
  chromium: ['clipboard-read', 'clipboard-write'],
  webkit: ['clipboard-read'],
  firefox: [],
}

function clientIdField(page: Page): Locator {
  return page.getByRole('textbox', { name: 'Client ID of your Spotify app' })
}

async function expectRefusal(page: Page, message: string | RegExp): Promise<void> {
  await expect(clientIdField(page)).toHaveAccessibleDescription(message)
  await expect(clientIdField(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(clientIdField(page)).toBeFocused()
  await expect(currentStep(page)).toHaveText(['Setup'])
}

for (const path of ['', 'index.html?x=1#y']) {
  test(`the Redirect URI of "/${path}" is the folder, and can be copied`, async ({
    page,
    context,
    browserName,
  }) => {
    await context.grantPermissions(CLIPBOARD_PERMISSIONS[browserName])
    await page.goto(`./${path}`)

    await expect(currentStep(page)).toHaveText(['Setup'])
    await expect(page.getByText(PAGE_ADDRESS, { exact: true })).toBeVisible()
    await button(page, 'Copy the Redirect URI').click()

    await expect(page.getByText('Copied', { exact: true })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PAGE_ADDRESS)
  })
}

test('when the address cannot be copied, the page says so', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await page.goto('./')

  await button(page, 'Copy the Redirect URI').click()

  await expect(page.getByText(/could not be copied/)).toBeVisible()
})

test('the instructions name what Spotify needs, and that this app is not official', async ({
  page,
}) => {
  await page.goto('./')

  const instructions = page.getByRole('list', { name: 'Create your own Spotify app' })
  await expect(instructions.getByRole('listitem')).toHaveCount(5)
  const dashboardLink = instructions.getByRole('link')
  await expect(dashboardLink).toHaveAttribute('href', 'https://developer.spotify.com/dashboard')
  await expect(instructions).toContainText('Redirect URI')
  await expect(instructions).toContainText('Web API')
  await expect(instructions).toContainText('User Management')
  await expect(page.getByRole('main')).toContainText('needs Spotify Premium')
  await expect(page.getByRole('main')).toContainText('not an official Spotify app')
  await expect(page.getByRole('textbox')).toHaveCount(1)
})

test('localhost is not accepted, and the link opens the same page on 127.0.0.1', async ({
  page,
}) => {
  await page.goto('http://localhost:4173/Spotmig/index.html?x=1')

  await expect(page.getByText('Spotify does not accept')).toBeVisible()
  await expect(clientIdField(page)).toHaveCount(0)
  await page.getByRole('main').getByRole('link').click()

  await expect(page).toHaveURL(`${PAGE_ADDRESS}index.html?x=1`)
  await expect(clientIdField(page)).toBeVisible()
})

test('an empty or a wrong Client ID is refused with the reason', async ({ page }) => {
  await page.goto('./')

  await button(page, 'Continue').click()
  await expectRefusal(page, 'Enter the Client ID of your Spotify app.')
  await clientIdField(page).fill('abc')
  await button(page, 'Continue').click()

  await expectRefusal(page, /exactly 32 characters/)
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
})

test('a Client ID is accepted, remembered after a reload, and can be changed', async ({ page }) => {
  await page.goto('./')
  await clientIdField(page).fill(`  ${CLIENT_ID} `)
  await button(page, 'Continue').click()

  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(page.locator(':focus')).toHaveRole('heading')
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({
    'spotmig:client-id': CLIENT_ID,
  })
  await page.reload()
  await expect(clientIdField(page)).toHaveValue(CLIENT_ID)
  await clientIdField(page).fill(OTHER_CLIENT_ID)
  await clientIdField(page).press('Enter')
  await expect(currentStep(page)).toHaveText(['Connect'])
  await button(page, 'Change the Client ID').click()

  await expect(currentStep(page)).toHaveText(['Setup'])
  await expect(clientIdField(page)).toHaveValue(OTHER_CLIENT_ID)
  await page.reload()
  await expect(clientIdField(page)).toHaveValue(OTHER_CLIENT_ID)
})

test('the setup works when the browser refuses to store', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('storage is blocked', 'SecurityError')
      },
    })
  })
  await page.goto('./')

  await clientIdField(page).fill(CLIENT_ID)
  await button(page, 'Continue').click()

  await expect(currentStep(page)).toHaveText(['Connect'])
})

test('the setup works in Spanish, at 320 px and only with the keyboard', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await page.goto('./')
  await expect(clientIdField(page)).toBeVisible()
  const focusedElement = page.locator(':focus')
  await languageButton(page, 'Español').press('Enter')
  await languageButton(page, 'English').focus()

  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveAttribute('href', 'https://developer.spotify.com/dashboard')
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText('Copiar la Redirect URI')
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveRole('textbox')
  await expect(focusedElement).toHaveAccessibleName('Client ID de tu app de Spotify')
  await page.keyboard.type('abc')
  await page.keyboard.press('Enter')
  await expect(focusedElement).toHaveAccessibleDescription(/exactamente 32 caracteres/)
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  await languageButton(page, 'English').click()
  await expect(clientIdField(page)).toHaveAccessibleDescription(/exactly 32 characters/)
  await expect(clientIdField(page)).toHaveValue('abc')
  const sizes = await page
    .getByRole('main')
    .locator('a, button, input')
    .evaluateAll((controls) => controls.map((control) => control.getBoundingClientRect().height))
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44)
  await clientIdField(page).fill(CLIENT_ID)
  await page.keyboard.press('Tab')
  await expect(focusedElement).toHaveText('Continue')
  await page.keyboard.press('Enter')

  await expect(currentStep(page)).toHaveText(['Connect'])
  expect(await overflowingElements(page)).toEqual([])
})

test('every control of the setup shows its focus, and works with Enter', async ({
  page,
  context,
  browserName,
}) => {
  await context.grantPermissions(CLIPBOARD_PERMISSIONS[browserName])
  await page.goto('./')
  await expect(clientIdField(page)).toBeVisible()
  const focusedControl = page.locator(':focus-visible')
  await languageButton(page, 'English').focus()

  for (const role of ['link', 'button', 'textbox', 'button'] as const) {
    await page.keyboard.press('Tab')
    await expect(focusedControl).toHaveRole(role)
    await expect(focusedControl).toHaveCSS('outline', '3px solid rgb(71, 193, 255)')
  }
  await button(page, 'Copy the Redirect URI').press('Enter')
  await expect(page.getByText('Copied', { exact: true })).toBeVisible()
  await clientIdField(page).fill(CLIENT_ID)
  await clientIdField(page).press('Enter')
  await button(page, 'Change the Client ID').press('Enter')

  await expect(clientIdField(page)).toHaveValue(CLIENT_ID)
})

test('the localhost page is translated and fits at 320 px', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await page.goto('http://localhost:4173/Spotmig/')

  await languageButton(page, 'Español').press('Enter')

  await expect(page.getByText('Spotify no acepta')).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
})

test('the demo has no setup step', async ({ page }) => {
  await page.goto('./?demo')

  await expect(button(page, SOURCE_BUTTON)).toBeVisible()
  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(page.getByRole('list', { name: 'Steps' }).getByRole('listitem')).toHaveText([
    'Connect',
    'Snapshot',
    'Review',
    'Migrate',
    'Result',
  ])
  await expect(clientIdField(page)).toHaveCount(0)
})
