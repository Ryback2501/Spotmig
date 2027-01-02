import { expect, type Locator, type Page, test } from '@playwright/test'

import { button, currentStep } from './demo-parts.ts'
import {
  expectCompleteMigration,
  jobBar,
  migrationState,
  PAUSE_BUTTON,
  startMigration,
} from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import { expectStoppedJob, migratedCount, waitForMigrated } from './reload-parts.ts'
import { openRealReview, openSpotifyServer } from './spotify-parts.ts'
import { changeTimeSpeed } from './time-parts.ts'

const OFFLINE_NOTICE =
  'There is no connection. You can see what is saved in this browser, but to continue you need a connection.'
const SPANISH_OFFLINE_NOTICE =
  'No hay conexión. Puedes ver lo que está guardado en este navegador, pero para continuar necesitas conexión.'
const APP_FILE =
  /^http:\/\/127\.0\.0\.1:4173\/Spotmig\/(index\.html|manifest\.webmanifest|assets\/[\w-]+\.(css|js)|icons\/[\w-]+\.png)$/
const APP_FILE_COUNT = 8

test.use({ serviceWorkers: 'allow' })
test.setTimeout(60_000)

function offlineNotice(page: Page): Locator {
  return page.getByRole('status').filter({ hasText: OFFLINE_NOTICE })
}

async function waitUntilSaved(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
}

async function reloadOffline(page: Page): Promise<void> {
  await waitUntilSaved(page)
  await page.context().setOffline(true)
  await page.reload()
}

function cacheNames(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => caches.keys())
}

function savedAddresses(page: Page): Promise<readonly string[]> {
  return page.evaluate(async () => {
    const savedRequests = await Promise.all(
      (await caches.keys()).map(async (name) => (await caches.open(name)).keys()),
    )
    return savedRequests.flat().map(({ url }) => url)
  })
}

async function expectOnlyAppFiles(page: Page): Promise<void> {
  const addresses = await savedAddresses(page)
  expect(addresses).toHaveLength(APP_FILE_COUNT)
  expect(addresses.filter((address) => !APP_FILE.test(address))).toEqual([])
}

test('once opened, the app opens again without a connection', async ({ page }) => {
  await page.goto('./')
  await expect(offlineNotice(page)).toHaveCount(0)

  await reloadOffline(page)

  await expect(page.getByRole('heading', { name: 'Spotmig' })).toBeVisible()
  await expect(page.getByRole('textbox')).toBeVisible()
  await expect(offlineNotice(page)).toBeVisible()
})

test('a paused migration shows its progress without a connection', async ({ page }) => {
  await startMigration(page)
  await changeTimeSpeed(page, 3)
  await waitForMigrated(page, 0)
  await button(page, PAUSE_BUTTON).click()
  await expect(migrationState(page)).toHaveText('Paused')
  const pausedCount = await migratedCount(page)

  await reloadOffline(page)

  await expectStoppedJob(page)
  await expect(jobBar(page)).toBeVisible()
  expect(await migratedCount(page)).toBe(pausedCount)
  await expect(offlineNotice(page)).toBeVisible()
})

test('a finished migration shows its result without a connection', async ({ page }) => {
  await startMigration(page)
  await expectCompleteMigration(page)

  await reloadOffline(page)

  await expectCompleteMigration(page)
  await expect(offlineNotice(page)).toBeVisible()
})

test(
  'a job with my accounts opens without a connection',
  { tag: '@chromium-only' },
  async ({ page, context }) => {
    await openSpotifyServer(context)
    await openRealReview(page)

    await reloadOffline(page)

    await expect(currentStep(page)).toHaveText(['Review'])
    await expect(offlineNotice(page)).toBeVisible()
  },
)

test('an address with a code and a state is never saved, and opens without a connection', async ({
  page,
}) => {
  await page.goto('./?code=x&state=y')
  await waitUntilSaved(page)
  await expectOnlyAppFiles(page)
  await page.context().setOffline(true)

  await page.goto('./?code=x&state=y')

  await expect(page.getByRole('heading', { name: 'The sign-in did not work' })).toBeVisible()
  await expectOnlyAppFiles(page)
})

test(
  'nothing from Spotify is saved when I use my accounts',
  { tag: '@chromium-only' },
  async ({ page, context }) => {
    const spotifyServer = await openSpotifyServer(context)
    await page.goto('./')
    await waitUntilSaved(page)

    await openRealReview(page)

    expect(spotifyServer.requests('SOURCE').length).toBeGreaterThan(0)
    await expectOnlyAppFiles(page)
  },
)

test('only the old files of this app are deleted', async ({ page }) => {
  await page.route('**/Spotmig/empty.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>empty</title>' }),
  )
  await page.goto('./empty.html')
  await page.evaluate(async () => {
    await caches.open('other-site')
    await caches.open('spotmig:app:old')
  })

  await page.goto('./')
  await waitUntilSaved(page)

  await expect.poll(() => cacheNames(page)).not.toContain('spotmig:app:old')
  const names = await cacheNames(page)
  expect(names).toContain('other-site')
  expect(names).toHaveLength(2)
})

test('files that another site deleted are saved again at the next visit', async ({ page }) => {
  await page.goto('./')
  await waitUntilSaved(page)
  await page.evaluate(async () => {
    await Promise.all((await caches.keys()).map((name) => caches.delete(name)))
  })

  await page.reload()

  await expect.poll(() => savedAddresses(page)).toHaveLength(APP_FILE_COUNT)
  await reloadOffline(page)
  await expect(page.getByRole('textbox')).toBeVisible()
})

test(
  'a page that is not of this build is not saved',
  { tag: '@chromium-only' },
  async ({ page, context }) => {
    await context.route('**/Spotmig/index.html', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>an older build</title>' }),
    )
    await page.goto('./')
    const installation = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.register('./service-worker.js')
      const worker = registration.installing ?? registration.active
      return new Promise((resolve) => {
        const tellWhenOver = (): void => {
          if (worker?.state === 'redundant' || worker?.state === 'activated') {
            resolve(worker.state)
          }
        }
        worker?.addEventListener('statechange', tellWhenOver)
        tellWhenOver()
      })
    })

    expect(installation).toBe('redundant')
    expect(await savedAddresses(page)).toEqual([])
  },
)

test('the development server registers no service worker', async ({ page }) => {
  await page.goto('http://127.0.0.1:5173/?demo')
  await expect(page.getByRole('heading', { name: 'Spotmig' })).toBeVisible()
  await page.waitForTimeout(500)

  const registrations = await page.evaluate(() => navigator.serviceWorker.getRegistrations())

  expect(registrations).toEqual([])
})

test('the page says when the connection is lost and when it is back', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('./?demo')

  await context.setOffline(true)

  await expect(offlineNotice(page)).toBeVisible()
  await languageButton(page, 'Español').click()
  await expect(page.getByText(SPANISH_OFFLINE_NOTICE)).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  await context.setOffline(false)
  await expect(page.getByText(SPANISH_OFFLINE_NOTICE)).toHaveCount(0)
})
