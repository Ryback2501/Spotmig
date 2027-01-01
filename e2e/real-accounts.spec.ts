import { expect, type Page, test } from '@playwright/test'

import { demoAccount } from '../src/fake/demo-account.ts'
import type { FakePlaylist } from '../src/fake/fake-account.ts'
import { button, REVIEW_BUTTON, SNAPSHOT_BUTTON, SNAPSHOT_TIMEOUT } from './demo-parts.ts'
import { FINISH_TIMEOUT, RESUME_BUTTON, waitForEnd } from './migration-parts.ts'
import { expectStoppedJob } from './reload-parts.ts'
import { REST_BUTTON } from './result-parts.ts'
import { choice, planTotal, skippedRows, START_BUTTON, SUGGESTION_BUTTON } from './review-parts.ts'
import { openSpotifyServer, signInToBothAccounts } from './spotify-parts.ts'

const PODCAST_URIS = demoAccount().library.shows.map(({ show }) => show.uri)

const WRITE_OF_SECOND_ROAD_TRIP_BATCH = 5

test.setTimeout(60_000)

function copiedUris({ entries }: Pick<FakePlaylist, 'entries'>): readonly string[] {
  return entries.flatMap(({ is_local: isLocal, item }) =>
    isLocal || item === null ? [] : [item.uri],
  )
}

function sourceUris(playlistName: string): readonly string[] {
  return demoAccount()
    .playlists.filter(({ name }) => name === playlistName)
    .flatMap(copiedUris)
}

async function openRealReview(page: Page): Promise<void> {
  await signInToBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await button(page, REVIEW_BUTTON).click(SNAPSHOT_TIMEOUT)
}

async function startOnly(page: Page, name: string): Promise<void> {
  await button(page, SUGGESTION_BUTTON).click()
  await choice(page, 'Short list').uncheck()
  await choice(page, name).check()
  await button(page, START_BUTTON).click()
}

async function migrateOnly(page: Page, name: string): Promise<void> {
  await startOnly(page, name)
  await waitForEnd(page)
}

test('a small playlist is copied with its order and details, and the source is only read', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await openRealReview(page)

  await migrateOnly(page, 'Focus')

  await expect(page.getByText('Checked: every copied entry matches')).toBeVisible()
  const copies = spotifyServer.copies('Focus')
  expect(copies).toMatchObject([{ description: 'Rock & roll', public: false }])
  expect(copies.flatMap(copiedUris)).toEqual(sourceUris('Focus'))
  const sourceMethods = spotifyServer.requests('SOURCE').map(({ method }) => method)
  expect(new Set(sourceMethods)).toEqual(new Set(['GET']))
})

test('the podcasts are saved in a later run, oldest first', async ({ page, context }) => {
  const spotifyServer = await openSpotifyServer(context)
  await openRealReview(page)
  await migrateOnly(page, 'Focus')
  expect(spotifyServer.savedUris()).toEqual([])
  await button(page, REST_BUTTON).click()

  await migrateOnly(page, 'Podcasts')

  await expect(page.getByText('5 migrated, 0 skipped, 0 failed of 5').first()).toBeVisible()
  expect(spotifyServer.savedUris()).toEqual(PODCAST_URIS.toReversed())
  expect(spotifyServer.copies('Focus')).toHaveLength(1)
})

test('a reload while a batch is on its way copies the playlist once and completely', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await openRealReview(page)
  await migrateOnly(page, 'Focus')
  await button(page, REST_BUTTON).click()
  spotifyServer.loseAnswerOfWrite(WRITE_OF_SECOND_ROAD_TRIP_BATCH)
  await startOnly(page, 'Road trip')
  await expect
    .poll(() => spotifyServer.writeCount(), FINISH_TIMEOUT)
    .toBe(WRITE_OF_SECOND_ROAD_TRIP_BATCH)

  await page.reload()
  await expectStoppedJob(page)
  await button(page, RESUME_BUTTON).click()
  await waitForEnd(page)

  const copies = spotifyServer.copies('Road trip')
  expect(copies).toHaveLength(1)
  expect(copies.flatMap(copiedUris)).toEqual(sourceUris('Road trip'))
})

test('the review shows how many items each part of my library has', async ({ page, context }) => {
  await openSpotifyServer(context)

  await openRealReview(page)

  await expect(choice(page, 'My playlists')).toHaveAccessibleName(/267 items/)
  await expect(choice(page, 'Liked Songs')).toHaveAccessibleName(/120 items/)
  await expect(choice(page, 'Albums')).toHaveAccessibleName(/30 items/)
  await expect(planTotal(page)).toContainText('498 items: 495 to migrate, 3 skipped')
})

test('a local file with no title does not stop the snapshot, and is listed as skipped', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)

  await openRealReview(page)

  const localFileRow = skippedRows(page).filter({ hasText: 'Local file' })
  await expect(localFileRow).toContainText('Item with no name')
  await expect(localFileRow).toContainText('position 121')
})
