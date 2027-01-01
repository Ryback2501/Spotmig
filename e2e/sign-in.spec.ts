import { expect, type Page, test } from '@playwright/test'

import {
  button,
  currentStep,
  DESTINATION_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import {
  chooseAccount,
  CLIENT_ID,
  enterClientId,
  openSpotifyServer,
  OTHER_CLIENT_ID,
  signInToBothAccounts,
} from './spotify-parts.ts'

const PAGE_ADDRESS = 'http://127.0.0.1:4173/'
const SOURCE_CONNECTED = 'Connected: Demo Source (source)'
const DESTINATION_CONNECTED = 'Connected: Demo Destination (destination)'
const CHANGE_SOURCE_BUTTON = 'Change the source account'
const CHANGE_DESTINATION_BUTTON = 'Change the destination account'
const CHANGE_CLIENT_ID_BUTTON = 'Change the Client ID'
const SIGN_IN_AGAIN_NOTE = /different Client ID.*sign in to your accounts again/

async function expectBothConnected(page: Page): Promise<void> {
  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
  await expect(page.getByText(DESTINATION_CONNECTED)).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
}

async function takeWholeSnapshot(page: Page): Promise<void> {
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByText('9 / 9')).toBeVisible(SNAPSHOT_TIMEOUT)
}

test('the source account is asked only for reading, and for which account to use', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)

  await expect(page.getByRole('main')).toContainText('which account')
  await expect(button(page, DESTINATION_BUTTON)).toBeDisabled()
  await button(page, SOURCE_BUTTON).click()

  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()
  expect(spotifyServer.authorizations).toHaveLength(1)
  expect(Object.fromEntries(spotifyServer.authorizations[0] ?? [])).toMatchObject({
    client_id: CLIENT_ID,
    redirect_uri: PAGE_ADDRESS,
    show_dialog: 'true',
    scope: 'playlist-read-private playlist-read-collaborative user-library-read user-follow-read',
  })
})

test('the return from Spotify shows who signed in, and leaves a clean address', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()

  await chooseAccount(page, 'Demo Source')

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
  await expect(page).toHaveURL(PAGE_ADDRESS)
  await expect(button(page, DESTINATION_BUTTON)).toBeEnabled()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL(PAGE_ADDRESS)
  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
})

test('after going back from Spotify without signing in, the account can be connected', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()

  await page.goBack()
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
})

test('with both accounts connected, a snapshot is taken, and the source is only read', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await signInToBothAccounts(page)
  await expectBothConnected(page)

  await takeWholeSnapshot(page)

  expect(spotifyServer.accessTokens('SOURCE').length).toBeGreaterThan(9)
  expect(new Set(spotifyServer.apiRequests.map(({ method }) => method))).toEqual(new Set(['GET']))
})

test('the same account twice is refused by name, and another one can be used', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')
  await button(page, DESTINATION_BUTTON).click()

  await chooseAccount(page, 'Demo Source')

  await expect(
    page.getByText('Both are the same account: Demo Source (source)', { exact: false }),
  ).toBeVisible()
  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
  await button(page, DESTINATION_BUTTON).click()
  await chooseAccount(page, 'Demo Destination')
  await expectBothConnected(page)
})

test('a reload keeps both sign-ins, and closing the tab forgets them', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await signInToBothAccounts(page)
  await expectBothConnected(page)
  const requestCount = spotifyServer.apiRequests.length

  await page.reload()

  await expectBothConnected(page)
  expect(spotifyServer.apiRequests).toHaveLength(requestCount)
  await page.close()
  const newPage = await context.newPage()
  await newPage.goto('./')
  await expect(currentStep(newPage)).toHaveText(['Setup'])
  await button(newPage, 'Continue').click()
  await expect(button(newPage, SOURCE_BUTTON)).toBeVisible()
  await expect(newPage.getByText(SOURCE_CONNECTED)).toHaveCount(0)
  await expect(button(newPage, DESTINATION_BUTTON)).toBeDisabled()
})

test('a connected account can be changed, and the other one stays', async ({ page, context }) => {
  await openSpotifyServer(context)
  await signInToBothAccounts(page)
  await expectBothConnected(page)
  await expect(button(page, CHANGE_DESTINATION_BUTTON)).toBeVisible()

  await button(page, CHANGE_SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Other')

  await expect(page.getByText('Connected: Demo Other (other)')).toBeVisible()
  await expect(page.getByText(SOURCE_CONNECTED)).toHaveCount(0)
  await expect(page.getByText(DESTINATION_CONNECTED)).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
})

test('the same Client ID keeps the sign-ins, and a different one forgets them', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await page.goto('./')
  await expect(page.getByText(SIGN_IN_AGAIN_NOTE)).toHaveCount(0)
  await signInToBothAccounts(page)
  await expectBothConnected(page)

  await button(page, CHANGE_CLIENT_ID_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Setup'])
  await expect(page.getByRole('textbox')).toHaveAccessibleDescription(SIGN_IN_AGAIN_NOTE)
  await button(page, 'Continue').click()
  await expectBothConnected(page)
  await button(page, CHANGE_CLIENT_ID_BUTTON).click()
  await enterClientId(page, OTHER_CLIENT_ID)

  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
  await expect(button(page, DESTINATION_BUTTON)).toBeDisabled()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')
  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
})

test('the Client ID cannot be changed while Spotify is asked who signed in', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  const letGo = spotifyServer.holdApiAnswers()
  await chooseAccount(page, 'Demo Source')

  await expect(page.getByText('Connecting…')).toBeVisible()
  await expect(button(page, CHANGE_CLIENT_ID_BUTTON)).toBeDisabled()
  letGo()

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
  await expect(button(page, CHANGE_CLIENT_ID_BUTTON)).toBeEnabled()
})

test('a Client ID changed in another tab does not touch the sign-ins of this one', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()
  const otherPage = await context.newPage()
  await otherPage.goto('./')
  await enterClientId(otherPage, OTHER_CLIENT_ID)
  await expect(currentStep(otherPage)).toHaveText(['Connect'])
  await otherPage.close()

  await chooseAccount(page, 'Demo Source')
  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
  await page.reload()
  await button(page, DESTINATION_BUTTON).click()
  await chooseAccount(page, 'Demo Destination')

  await expectBothConnected(page)
  expect(spotifyServer.authorizations.map((query) => query.get('client_id'))).toEqual([
    CLIENT_ID,
    CLIENT_ID,
  ])
})

test('a snapshot works more than an hour later, without signing in again', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await page.clock.install()
  await signInToBothAccounts(page)
  await expectBothConnected(page)

  await page.clock.fastForward('01:05:00')
  spotifyServer.letTimePass(65 * 60_000)
  await takeWholeSnapshot(page)

  expect(spotifyServer.authorizations).toHaveLength(2)
  expect(spotifyServer.forms.map((form) => form.get('grant_type'))).toContain('refresh_token')
})

test('the tokens are only in the session storage of the tab', async ({ page, context }) => {
  await openSpotifyServer(context)
  await signInToBothAccounts(page)
  await expectBothConnected(page)
  await takeWholeSnapshot(page)

  const stored = await page.evaluate(async () => {
    const databases = await indexedDB.databases()
    const contents = await Promise.all(
      databases.map(
        ({ name = '' }) =>
          new Promise<string>((resolve) => {
            const opening = indexedDB.open(name)
            opening.addEventListener('success', () => {
              const objectStoreNames = [...opening.result.objectStoreNames]
              const reading = opening.result
                .transaction(objectStoreNames)
                .objectStore(objectStoreNames[0] ?? '')
                .getAll()
              reading.addEventListener('success', () => {
                resolve(JSON.stringify(reading.result))
              })
            })
          }),
      ),
    )
    return {
      database: contents.join(''),
      local: JSON.stringify({ ...localStorage }),
      session: JSON.stringify({ ...sessionStorage }),
      sessionKeys: Object.keys(sessionStorage),
      cookies: document.cookie,
    }
  })

  expect(stored.session).toContain('fake-token-access-source')
  expect(stored.session).toContain('fake-token-refresh-destination')
  expect(stored.sessionKeys.filter((key) => !key.startsWith('spotmig:'))).toEqual([])
  expect(stored.database).toContain('Road trip')
  expect(`${stored.database}${stored.local}${stored.cookies}`).not.toContain('fake-token')
})

test('requests go only to the page and to Spotify', async ({ page, context }) => {
  await openSpotifyServer(context)
  const origins = new Set<string>()
  page.on('request', (request) => {
    const { protocol, origin } = new URL(request.url())
    if (protocol !== 'data:') {
      origins.add(origin)
    }
  })

  await signInToBothAccounts(page)
  await takeWholeSnapshot(page)

  expect([...origins].sort()).toEqual([
    'http://127.0.0.1:4173',
    'https://accounts.spotify.com',
    'https://api.spotify.com',
  ])
})

test('a return that this tab did not start is refused, without a request', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await expect(page.getByRole('heading', { name: 'Spotify' })).toBeVisible()

  await page.goto('./?code=x&state=SOURCE.y')

  await expect(page.getByText('this sign-in was not started in this tab')).toBeVisible()
  await expect(page).toHaveURL(PAGE_ADDRESS)
  expect(spotifyServer.forms).toEqual([])
  expect(spotifyServer.apiRequests).toEqual([])
})

test('a sign-in that is cancelled leaves the other account connected', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')
  await button(page, DESTINATION_BUTTON).click()

  await chooseAccount(page, 'Cancel')
  await expect(page.getByText('access_denied')).toBeVisible()
  await expect(page).toHaveURL(PAGE_ADDRESS)
  await page.reload()

  await expect(page.getByText(SOURCE_CONNECTED)).toBeVisible()
  await expect(button(page, DESTINATION_BUTTON)).toBeEnabled()
})

test('the connect step works in Spanish, at 320 px and only with the keyboard', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await page.setViewportSize({ width: 320, height: 640 })
  await signInToBothAccounts(page)
  await expectBothConnected(page)

  await languageButton(page, 'Español').press('Enter')
  await expect(page.getByText('Conectada: Demo Source (source)')).toBeVisible()
  await expect(page.getByRole('main')).toContainText('qué cuenta')
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  const heights = await page
    .getByRole('main')
    .getByRole('button')
    .evaluateAll((controls) => controls.map((control) => control.getBoundingClientRect().height))
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
  await languageButton(page, 'English').focus()
  const focusedControl = page.locator(':focus-visible')
  for (const name of [
    'Cambiar la cuenta de origen',
    'Cambiar la cuenta de destino',
    'Leer la biblioteca',
    'Cambiar el Client ID',
  ]) {
    await page.keyboard.press('Tab')
    await expect(focusedControl).toHaveText(name)
  }
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox')).toHaveAccessibleDescription(/otro Client ID/)
  await page.getByRole('textbox').fill('')
  expect(await overflowingElements(page)).toEqual([])
})
