import { expect, type Page, test } from '@playwright/test'

import {
  button,
  currentStep,
  DESTINATION_BUTTON,
  SNAPSHOT_BUTTON,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import {
  chooseAccount,
  enterClientId,
  openSpotifyServer,
  OTHER_CLIENT_ID,
} from './spotify-parts.ts'

const PAGE_ADDRESS = 'http://127.0.0.1:4173/'
const TOKEN_ADDRESS = 'https://accounts.spotify.com/api/token'
const TRY_AGAIN_BUTTON = 'Try again'
const CHANGE_CLIENT_ID_BUTTON = 'Change the Client ID'
const SOURCE_CONNECTED = 'Connected: Demo Source (source)'
const DESTINATION_CONNECTED = 'Connected: Demo Destination (destination)'

async function openSourceSignIn(page: Page): Promise<void> {
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()
}

async function expectExplanation(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.getByRole('heading', { name: 'The sign-in did not work' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText(text)
  await expect(page).toHaveURL(PAGE_ADDRESS)
  await expect(currentStep(page)).toHaveText(['Connect'])
}

test('a permission that is not given is explained, and can be given later', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await openSourceSignIn(page)

  await chooseAccount(page, 'Cancel')
  await expectExplanation(page, 'You did not give permission')
  await button(page, TRY_AGAIN_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Connect'])
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
})

test('a return in a new tab is explained, and sends nothing to Spotify', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)

  await page.goto('./?code=x&state=y')

  await expectExplanation(page, 'This sign-in was not started in this tab')
  await expect(page.getByRole('main')).toContainText('installed app')
  await button(page, TRY_AGAIN_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Setup'])
  await enterClientId(page)
  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
  expect(spotifyServer.authorizations).toEqual([])
  expect(spotifyServer.forms).toEqual([])
  expect(spotifyServer.apiRequests).toEqual([])
})

test('an error that Spotify sends back is explained, and never shown as it is', async ({
  page,
}) => {
  await page.goto('./?error=server_error&state=y')
  await expectExplanation(page, 'a problem at Spotify')
  await expect(button(page, TRY_AGAIN_BUTTON)).toBeVisible()

  await page.goto('./?error=Visit+another+site')

  await expectExplanation(page, 'a problem at Spotify')
  await expect(page.getByText('Visit another site')).toHaveCount(0)
})

test('an account missing from User Management is explained, and can be added', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await openSourceSignIn(page)
  spotifyServer.refuseRequests(403)

  await chooseAccount(page, 'Demo Source')
  await expectExplanation(page, 'User Management')
  spotifyServer.acceptRequests()
  await button(page, TRY_AGAIN_BUTTON).click()
  await expect(page.getByText(SOURCE_CONNECTED)).toHaveCount(0)
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
})

test('when the destination fails, the source is still connected', async ({ page, context }) => {
  const spotifyServer = await openSpotifyServer(context)
  await openSourceSignIn(page)
  await chooseAccount(page, 'Demo Source')
  await button(page, DESTINATION_BUTTON).click()
  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()
  spotifyServer.refuseRequests(403)

  await chooseAccount(page, 'Demo Destination')
  await expectExplanation(page, 'User Management')
  await button(page, TRY_AGAIN_BUTTON).click()

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
  spotifyServer.acceptRequests()
  await button(page, DESTINATION_BUTTON).click()
  await chooseAccount(page, 'Demo Destination')
  await expect(page.getByText(DESTINATION_CONNECTED)).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
})

test('a blocked connection is explained, and the sign-in works once it is back', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await openSourceSignIn(page)
  await page.route(TOKEN_ADDRESS, (route) => route.abort())

  await chooseAccount(page, 'Demo Source')
  await expectExplanation(page, 'There is no connection')
  await page.unroute(TOKEN_ADDRESS)
  await button(page, TRY_AGAIN_BUTTON).click()
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
})

test('a code that Spotify no longer accepts is explained', async ({ page, context }) => {
  await openSpotifyServer(context)
  await openSourceSignIn(page)
  await page.route(TOKEN_ADDRESS, (route) =>
    route.fulfill({
      status: 400,
      headers: { 'access-control-allow-origin': '*' },
      json: { error: 'invalid_grant' },
    }),
  )

  await chooseAccount(page, 'Demo Source')

  await expectExplanation(page, 'no longer accepts')
  await expect(button(page, TRY_AGAIN_BUTTON)).toBeVisible()
})

test('with the quota used up, another Client ID can be entered', async ({ page, context }) => {
  const spotifyServer = await openSpotifyServer(context)
  await openSourceSignIn(page)
  spotifyServer.refuseRequests(429, { error: { status: 429, reason: 'QUOTA_EXCEEDED' } })

  await chooseAccount(page, 'Demo Source')
  await expectExplanation(page, 'quota')
  await button(page, TRY_AGAIN_BUTTON).click()
  await expectExplanation(page, 'quota')
  await button(page, CHANGE_CLIENT_ID_BUTTON).click()
  spotifyServer.acceptRequests()
  await enterClientId(page, OTHER_CLIENT_ID)

  await expect(currentStep(page)).toHaveText(['Connect'])
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')
  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
})

test('the connect step says what to check when Spotify shows INVALID_CLIENT', async ({ page }) => {
  await page.goto('./')
  await enterClientId(page)

  await expect(page.getByText(/INVALID_CLIENT.*Client ID.*Redirect URI/)).toBeVisible()
  await page.goto('./?demo')
  await expect(button(page, SOURCE_BUTTON)).toBeVisible()
  await expect(page.getByText('INVALID_CLIENT')).toHaveCount(0)
})

test('an explanation is translated, fits at 320 px and works with the keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('./?code=x&state=y')
  await expectExplanation(page, 'This sign-in was not started in this tab')
  await expect(page.locator(':focus')).toHaveRole('heading')

  await languageButton(page, 'Español').click()

  await expect(page.getByRole('main')).toContainText(
    'Este inicio de sesión no se empezó en esta pestaña',
  )
  await expect(page.getByText('This sign-in was not started')).toHaveCount(0)
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  await languageButton(page, 'English').focus()
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus-visible')).toHaveText('Intentarlo de nuevo')
  await page.keyboard.press('Enter')
  await expect(currentStep(page)).toHaveText(['Preparación'])
})
