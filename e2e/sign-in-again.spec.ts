import { type BrowserContext, expect, type Page, test } from '@playwright/test'

import { button } from './demo-parts.ts'
import {
  expectCompleteMigration,
  FINISH_TIMEOUT,
  jobBar,
  migrationState,
  PAUSE_BUTTON,
  RESUME_BUTTON,
} from './migration-parts.ts'
import { overflowingElements } from './page-parts.ts'
import { expectStoppedJob, migratedCount, waitForMigrated } from './reload-parts.ts'
import { START_BUTTON } from './review-parts.ts'
import {
  chooseAccount,
  DESTINATION_SIGN_IN_BUTTON,
  openRealReview,
  openSpotifyServer,
  SOURCE_SIGN_IN_BUTTON,
} from './spotify-parts.ts'

const DESTINATION_NEEDED = 'Paused: the destination account has to sign in again.'
const BOTH_NEEDED = 'Paused: the source account and the destination account have to sign in again.'
const PLAYLIST_NAMES = ['Road trip', 'Short list', 'Focus']

type SpotifyServer = Awaited<ReturnType<typeof openSpotifyServer>>

test.use({ viewport: { width: 320, height: 640 } })
test.setTimeout(60_000)

async function startRealMigration(page: Page, context: BrowserContext): Promise<SpotifyServer> {
  const spotifyServer = await openSpotifyServer(context)
  await openRealReview(page)
  await button(page, START_BUTTON).click()
  await waitForMigrated(page, 0)
  return spotifyServer
}

async function deleteDestinationTokens(page: Page): Promise<void> {
  await page.evaluate(() => {
    sessionStorage.removeItem('spotmig:tokens:DESTINATION')
  })
}

async function pauseMigration(page: Page): Promise<void> {
  await button(page, PAUSE_BUTTON).click()
  await expectStoppedJob(page)
}

async function signInAsDestination(page: Page, accountName: string): Promise<void> {
  await button(page, DESTINATION_SIGN_IN_BUTTON).click()
  await chooseAccount(page, accountName)
}

async function expectCompleteCopies(page: Page, spotifyServer: SpotifyServer): Promise<void> {
  await expectCompleteMigration(page)
  const copyCounts = PLAYLIST_NAMES.map((name) => spotifyServer.copies(name).length)
  expect(copyCounts).toEqual([1, 1, 1])
}

test('after closing the tab both accounts sign in again, and Resume continues the migration', async ({
  page,
  context,
}) => {
  const spotifyServer = await startRealMigration(page, context)
  const countBefore = await migratedCount(page)
  await page.close()
  const newPage = await context.newPage()
  await newPage.goto('./')

  await expect(migrationState(newPage)).toHaveText(BOTH_NEEDED)
  await expect(jobBar(newPage)).toBeVisible()
  expect(await migratedCount(newPage)).toBeGreaterThanOrEqual(countBefore)
  await button(newPage, SOURCE_SIGN_IN_BUTTON).click()
  await chooseAccount(newPage, 'Demo Source')
  await expect(migrationState(newPage)).toHaveText(DESTINATION_NEEDED)
  await signInAsDestination(newPage, 'Demo Destination')

  await expectStoppedJob(newPage)
  const writeCount = spotifyServer.writeCount()
  await newPage.waitForTimeout(500)
  expect(spotifyServer.writeCount()).toBe(writeCount)
  await button(newPage, RESUME_BUTTON).click()
  await expectCompleteCopies(newPage, spotifyServer)
})

test('a different destination account is refused with both names, and the right one continues', async ({
  page,
  context,
}) => {
  const spotifyServer = await startRealMigration(page, context)
  await deleteDestinationTokens(page)
  await expect(migrationState(page)).toHaveText(DESTINATION_NEEDED)

  await signInAsDestination(page, 'Demo Other')

  await expect(
    page.getByText(
      'This job started with Demo Destination (destination) as the destination account, but you signed in with Demo Other (other). Sign in with Demo Destination.',
    ),
  ).toBeVisible()
  await expect(migrationState(page)).toHaveText(DESTINATION_NEEDED)
  expect(await overflowingElements(page)).toEqual([])
  await signInAsDestination(page, 'Demo Destination')
  await expectCompleteCopies(page, spotifyServer)
})

test('on a wide screen the explanation has the room it needs', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await startRealMigration(page, context)
  await deleteDestinationTokens(page)

  await signInAsDestination(page, 'Cancel')

  const explanation = page.getByText('You did not give permission on Spotify’s page.')
  await expect(explanation).toBeVisible()
  expect((await explanation.boundingBox())?.width).toBeGreaterThan(300)
  expect((await migrationState(page).boundingBox())?.width).toBeGreaterThan(300)
})

test('a sign-in that is lost in the middle is asked for, and the migration goes on by itself', async ({
  page,
  context,
}) => {
  const spotifyServer = await startRealMigration(page, context)

  await deleteDestinationTokens(page)

  await expect(migrationState(page)).toHaveText(DESTINATION_NEEDED, FINISH_TIMEOUT)
  await expect(button(page, RESUME_BUTTON)).toBeHidden()
  await signInAsDestination(page, 'Demo Destination')
  await expectCompleteCopies(page, spotifyServer)
})

test('a migration that I had paused stays paused after the sign-in', async ({ page, context }) => {
  const spotifyServer = await startRealMigration(page, context)
  await pauseMigration(page)
  await deleteDestinationTokens(page)
  await button(page, RESUME_BUTTON).click()
  await expect(migrationState(page)).toHaveText(DESTINATION_NEEDED)

  await signInAsDestination(page, 'Demo Destination')

  await expectStoppedJob(page)
  await button(page, RESUME_BUTTON).click()
  await expectCompleteCopies(page, spotifyServer)
})

test('a paused migration names the missing account after a reload, and stays paused', async ({
  page,
  context,
}) => {
  await startRealMigration(page, context)
  await pauseMigration(page)
  await deleteDestinationTokens(page)

  await page.reload()

  await expect(migrationState(page)).toHaveText(DESTINATION_NEEDED)
  await signInAsDestination(page, 'Demo Destination')
  await expectStoppedJob(page)
})

test('refusing on Spotify’s page comes back to the same job, with the explanation', async ({
  page,
  context,
}) => {
  const spotifyServer = await startRealMigration(page, context)
  await deleteDestinationTokens(page)
  await expect(migrationState(page)).toHaveText(DESTINATION_NEEDED)
  const countBefore = await migratedCount(page)

  await signInAsDestination(page, 'Cancel')

  await expect(page.getByRole('heading', { name: 'Migration', exact: true })).toBeVisible()
  await expect(page.getByText('You did not give permission on Spotify’s page.')).toBeVisible()
  await expect(migrationState(page)).toHaveText(DESTINATION_NEEDED)
  expect(await migratedCount(page)).toBe(countBefore)
  await signInAsDestination(page, 'Demo Destination')
  await expectCompleteCopies(page, spotifyServer)
})
