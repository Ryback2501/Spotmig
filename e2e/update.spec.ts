import { test as base, expect, type Locator, type Page } from '@playwright/test'

import { button, connectBothAccounts, SOURCE_BUTTON } from './demo-parts.ts'
import {
  countdown,
  expectCompleteMigration,
  FINISH_TIMEOUT,
  migrationState,
  PAUSE_BUTTON,
  RESUME_BUTTON,
  startMigration,
} from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import { expectStoppedJob, migratedCount, waitForMigrated } from './reload-parts.ts'
import { chooseAccount, enterClientId, openSpotifyServer } from './spotify-parts.ts'
import { changeTimeSpeed } from './time-parts.ts'
import { UpdatedAppServer } from './updated-app-server.ts'
import { hidePage, showPage } from './visibility-parts.ts'

const OLD_TEXT = 'This app is not affiliated with Spotify.'
const NEW_TEXT = 'This is the new version.'
const READY = 'A new version is ready. Updating reloads every open tab of this app.'
const WAITING =
  'A new version is ready. You can update when the job that is running is paused or finished.'
const SPANISH_READY =
  'Hay una versión nueva. Al actualizar se recargan todas las pestañas abiertas de esta app.'
const SPANISH_WAITING =
  'Hay una versión nueva. Podrás actualizar cuando el trabajo en marcha esté en pausa o terminado.'

const test = base.extend<{ appServer: UpdatedAppServer }>({
  appServer: async ({ playwright }, use) => {
    const preview = await playwright.request.newContext()
    await use(new UpdatedAppServer(preview))
    await preview.dispose()
  },
  baseURL: async ({ appServer }, use) => {
    await use(await appServer.start())
    appServer.stop()
  },
})

test.use({ serviceWorkers: 'allow' })
test.setTimeout(60_000)

function message(page: Page, text: string): Locator {
  return page.getByText(text, { exact: true })
}

function updateButton(page: Page, name = 'Update'): Locator {
  return page.getByRole('button', { name, exact: true })
}

async function openFirstVersion(page: Page): Promise<void> {
  await page.goto('./')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
}

async function publishNewVersion(appServer: UpdatedAppServer): Promise<void> {
  await appServer.publishNewVersion({ oldText: OLD_TEXT, newText: NEW_TEXT })
}

async function countLoads(page: Page): Promise<void> {
  await page.addInitScript(() => {
    sessionStorage.setItem('loads', String(Number(sessionStorage.getItem('loads') ?? 0) + 1))
  })
}

function loads(page: Page): Promise<string | null> {
  return page.evaluate(() => sessionStorage.getItem('loads'))
}

test('the first visit shows no message, and does not load the page twice', async ({ page }) => {
  await countLoads(page)
  await openFirstVersion(page)

  await page.waitForTimeout(500)

  expect(await loads(page)).toBe('1')
  await expect(updateButton(page)).toBeHidden()
})

test('the old version stays until I press Update, which reloads every tab once', async ({
  page,
  context,
  appServer,
}) => {
  await openFirstVersion(page)
  const secondPage = await context.newPage()
  await secondPage.goto('./?demo')
  await publishNewVersion(appServer)
  await countLoads(page)
  await countLoads(secondPage)
  await page.reload()
  await expect(message(page, READY)).toBeVisible()
  await expect(message(page, READY)).toHaveRole('status')
  await expect(page.getByText(OLD_TEXT)).toBeVisible()

  await updateButton(page).click()

  await expect(page.getByText(NEW_TEXT)).toBeVisible()
  await expect(secondPage.getByText(NEW_TEXT)).toBeVisible()
  await page.waitForTimeout(500)
  expect(await loads(page)).toBe('2')
  expect(await loads(secondPage)).toBe('1')
  await expect(updateButton(page)).toBeHidden()
  await expect(updateButton(secondPage)).toBeHidden()
})

test('a page that is open since the first visit does not change without asking', async ({
  page,
  appServer,
}) => {
  await openFirstVersion(page)
  await publishNewVersion(appServer)

  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update()
  })

  await expect(message(page, READY)).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByText(OLD_TEXT)).toBeVisible()
})

test('the update waits while a migration runs, and can be done once it is paused', async ({
  page,
  appServer,
}) => {
  await openFirstVersion(page)
  await publishNewVersion(appServer)
  await startMigration(page)
  await changeTimeSpeed(page, 3)
  await expect(message(page, WAITING)).toBeVisible()
  await expect(updateButton(page)).toHaveAttribute('aria-disabled', 'true')

  await updateButton(page).click({ force: true })
  await waitForMigrated(page, await migratedCount(page))

  await expect(page.getByText(OLD_TEXT)).toBeVisible()
  await button(page, PAUSE_BUTTON).click()
  await expect(migrationState(page)).toHaveText('Paused')
  await expect(message(page, READY)).toBeVisible()
  await updateButton(page).click()
  await expect(page.getByText(NEW_TEXT)).toBeVisible()
  await expectStoppedJob(page)
  await changeTimeSpeed(page, 20)
  await button(page, RESUME_BUTTON).click()
  await expectCompleteMigration(page)
})

test('the update waits during a rate limit', async ({ page, appServer }) => {
  await openFirstVersion(page)
  await publishNewVersion(appServer)
  await startMigration(page, './?demo&problem=rate-limit')
  await expect(countdown(page)).toBeVisible(FINISH_TIMEOUT)
  await changeTimeSpeed(page, 1)

  await expect(message(page, WAITING)).toBeVisible()
  await expect(updateButton(page)).toHaveAttribute('aria-disabled', 'true')
})

test('the update waits for a migration in another tab', async ({ page, context, appServer }) => {
  await openFirstVersion(page)
  await publishNewVersion(appServer)
  await page.reload()
  await expect(message(page, READY)).toBeVisible()
  const secondPage = await context.newPage()
  await startMigration(secondPage)
  await changeTimeSpeed(secondPage, 3)

  await expect(message(page, WAITING)).toBeVisible()
  await updateButton(page).click({ force: true })

  await waitForMigrated(secondPage, await migratedCount(secondPage))
  await expect(page.getByText(OLD_TEXT)).toBeVisible()
  await button(secondPage, PAUSE_BUTTON).click()
  await expect(message(page, READY)).toBeVisible()
  await updateButton(page).click()
  await expect(page.getByText(NEW_TEXT)).toBeVisible()
  await expectStoppedJob(secondPage)
  await expect(secondPage.getByText(NEW_TEXT)).toBeVisible()
})

test(
  'the update waits while another tab finishes a sign-in',
  { tag: '@chromium-only' },
  async ({ page, context, appServer }) => {
    await openSpotifyServer(context)
    const answers = new EventTarget()
    const answer = new Promise((resolve) => {
      answers.addEventListener('sent', resolve)
    })
    await context.route('https://accounts.spotify.com/api/token', async (route) => {
      await answer
      await route.fallback()
    })
    await openFirstVersion(page)
    await publishNewVersion(appServer)
    await page.reload()
    await expect(message(page, READY)).toBeVisible()
    const secondPage = await context.newPage()
    await secondPage.goto('./')
    await enterClientId(secondPage)
    await button(secondPage, SOURCE_BUTTON).click()

    await chooseAccount(secondPage, 'Demo Source')

    await expect(message(page, WAITING)).toBeVisible()
    answers.dispatchEvent(new Event('sent'))
    await expect(secondPage.getByText('Connected: Demo Source (source)')).toBeVisible()
    await expect(message(page, READY)).toBeVisible()
  },
)

test('a closed message comes back the next time I open the app', async ({ page, appServer }) => {
  await openFirstVersion(page)
  await publishNewVersion(appServer)
  await page.goto('./?demo')
  await expect(message(page, READY)).toBeVisible()

  await page.getByRole('button', { name: 'Close', exact: true }).click()

  await expect(message(page, READY)).toBeHidden()
  await expect(updateButton(page)).toBeHidden()
  await expect(page.locator(':focus')).toHaveRole('heading')
  await connectBothAccounts(page)
  await expect(page.getByText(OLD_TEXT)).toBeVisible()
  await expect(updateButton(page)).toBeHidden()
  await page.reload()
  await expect(message(page, READY)).toBeVisible()
})

test('the message is translated, fits at 320 px and is not green', async ({ page, appServer }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openFirstVersion(page)
  await publishNewVersion(appServer)
  await startMigration(page)
  await changeTimeSpeed(page, 1)
  await expect(message(page, WAITING)).toBeVisible()

  await languageButton(page, 'Español').click()

  await expect(message(page, SPANISH_WAITING)).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
  await button(page, 'Pausar').click()
  await expect(message(page, SPANISH_READY)).toBeVisible()
  const updateBox = await updateButton(page, 'Actualizar').boundingBox()
  expect(updateBox?.height).toBeGreaterThanOrEqual(44)
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
})

test('the app looks again when it is shown after more than an hour', async ({
  page,
  appServer,
}) => {
  await openFirstVersion(page)
  await publishNewVersion(appServer)
  await hidePage(page)
  await showPage(page)
  await page.waitForTimeout(500)
  await expect(updateButton(page)).toBeHidden()

  await page.evaluate(() => {
    const later = Date.now() + 61 * 60 * 1000
    Date.now = () => later
  })
  await hidePage(page)
  await showPage(page)

  await expect(message(page, READY)).toBeVisible()
})
