import { expect, test } from '@playwright/test'

import { currentStep } from './demo-parts.ts'
import {
  announcements,
  countsIn,
  FINISH_TIMEOUT,
  JOB_BAR,
  jobBar,
  loweredBars,
  migrationState,
  runningRow,
  runningRowTexts,
  shownBars,
  startMigration,
  stepRows,
  waitForEnd,
} from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import { changeTimerSpeed } from './review-parts.ts'

const STEP_NAMES = [
  'Focus',
  'Short list',
  'Road trip',
  'Liked Songs',
  'Albums',
  'Artists',
  'Followed playlists',
  'Podcasts',
  'Episodes',
  'Audiobooks',
]
const FINAL_COUNTS = '495 migrated, 3 skipped, 0 failed of 498'

test.setTimeout(60_000)

test('the migration runs to the end, and no number ever goes down', async ({ page }) => {
  const requestedUrls: string[] = []
  page.on('request', (request) => requestedUrls.push(request.url()))
  await startMigration(page)

  await expect(currentStep(page)).toHaveText(['Migrate'])
  await expect(page.getByText('Keep this page open')).toBeVisible()
  await waitForEnd(page)

  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
  await expect(jobBar(page)).toHaveAttribute('aria-valuenow', '100')
  await expect(page.getByText('Keep this page open')).toBeHidden()
  const bars = await shownBars(page, JOB_BAR)
  expect(new Set(bars.map(({ percentage }) => percentage)).size).toBeGreaterThan(10)
  const stepBars = await Promise.all(STEP_NAMES.map((name) => shownBars(page, name)))
  expect(stepBars.map((shown) => shown.length > 0)).toEqual(STEP_NAMES.map(() => true))
  expect([bars, ...stepBars].flatMap(loweredBars)).toEqual([])
  const { origin } = new URL(page.url())
  expect(requestedUrls.filter((url) => new URL(url).origin !== origin)).toEqual([])
})

test('the bar of the step shows the playlist by its name, up to its last entry', async ({
  page,
}) => {
  await startMigration(page)
  await waitForEnd(page)

  const bars = await shownBars(page, 'Road trip')
  expect([...new Set(bars.map(({ counts }) => counts))]).toEqual([
    '100 migrated, 0 skipped, 0 failed of 250',
    '200 migrated, 0 skipped, 0 failed of 250',
    '248 migrated, 0 skipped, 0 failed of 250',
    '248 migrated, 2 skipped, 0 failed of 250',
  ])
  expect(bars.at(-1)?.percentage).toBe(100)
  const [firstLikedSongs] = await shownBars(page, 'Liked Songs')
  expect(firstLikedSongs?.counts).toBe('40 migrated, 0 skipped, 0 failed of 120')
})

test('the list says what is done, what is running and what waits', async ({ page }) => {
  await startMigration(page)
  await changeTimerSpeed(page, 1)

  await expect(stepRows(page)).toHaveCount(10)
  await expect(stepRows(page)).toContainText(STEP_NAMES)
  await expect(runningRow(page)).toHaveCount(1)
  await expect(stepRows(page).filter({ hasText: 'Audiobooks' })).toContainText('Waiting')
  await changeTimerSpeed(page, 20)
  await waitForEnd(page)

  await expect(stepRows(page).filter({ hasText: 'Done' })).toHaveCount(10)
  await expect(runningRow(page)).toHaveCount(0)
  expect(await runningRowTexts(page)).toEqual([
    ...['FocusRunning', 'Short listRunning', 'Road tripRunning', 'Liked SongsRunning'],
    ...['AlbumsRunning', 'ArtistsRunning', 'Followed playlistsRunning', 'PodcastsRunning'],
    ...['EpisodesRunning', 'AudiobooksRunning'],
  ])
})

test('a playlist that kept changing is marked as skipped', async ({ page }) => {
  await startMigration(page, './?demo&problem=changing')
  await waitForEnd(page)

  await expect(stepRows(page).filter({ hasText: 'Focus' })).toContainText('Skipped')
  await expect(stepRows(page).filter({ hasText: 'Done' })).toHaveCount(9)
})

test('another language in the middle changes every text, and the migration goes on', async ({
  page,
}) => {
  await startMigration(page)
  await changeTimerSpeed(page, 1)
  await expect(jobBar(page)).not.toHaveAttribute('aria-valuenow', '0', FINISH_TIMEOUT)

  await languageButton(page, 'Español').click()

  await expect(migrationState(page)).toHaveText('En marcha')
  await expect(jobBar(page, JOB_BAR)).toHaveCount(0)
  await expect(page.getByText(/\d+ migrados, 0 omitidos, 0 fallidos de 498/)).toBeVisible()
  await expect(page.getByText('No cierres esta página')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Migración' })).toBeVisible()
  const rows = page.getByRole('list', { name: 'Playlists y categorías' }).getByRole('listitem')
  await expect(rows.nth(3)).toContainText('Canciones que te gustan')
  await expect(page.getByRole('listitem').filter({ hasText: 'En espera' })).not.toHaveCount(0)
  await changeTimerSpeed(page, 20)
  await expect(migrationState(page)).toHaveText('Terminada', FINISH_TIMEOUT)
  await expect(page.getByText('495 migrados, 3 omitidos, 0 fallidos de 498')).toBeVisible()
  const bars = await shownBars(page, 'Toda la migración')
  const migratedCounts = bars.map((bar) => countsIn(bar)[0] ?? 0)
  expect(migratedCounts[0]).toBeGreaterThan(0)
  expect(migratedCounts).toEqual(migratedCounts.toSorted((one, other) => one - other))
})

test('the large library separates the thousands in both languages', async ({ page }) => {
  await startMigration(page, './?demo&library=large')
  await waitForEnd(page)

  await expect(page.getByText('8,000 migrated, 0 skipped, 0 failed of 8,000')).toBeVisible()
  await languageButton(page, 'Español').click()

  await expect(page.getByText('8.000 migrados, 0 omitidos, 0 fallidos de 8.000')).toBeVisible()
})

test('a library that the demo does not have is named, and the demo does not start', async ({
  page,
}) => {
  await page.goto('./?demo&library=huge')

  await expect(page.getByText('“huge”')).toBeVisible()
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
})

test('each bar has its role, its name and its lowest, highest and current value', async ({
  page,
}) => {
  await startMigration(page)
  await waitForEnd(page)

  const bars = page.getByRole('progressbar')
  await expect(bars).toHaveCount(2)
  await expect(bars.nth(0)).toHaveAccessibleName(JOB_BAR)
  await expect(bars.nth(1)).toHaveAccessibleName('Audiobooks')
  await expect(bars.nth(0)).toHaveAttribute('aria-valuemin', '0')
  await expect(bars.nth(0)).toHaveAttribute('aria-valuemax', '100')
  await expect(bars.nth(0)).toHaveAttribute('aria-valuenow', '100')
  await expect(bars.nth(0)).toHaveAttribute('aria-valuetext', FINAL_COUNTS)
  await expect(bars.nth(1)).toHaveAttribute('aria-valuemin', '0')
  await expect(bars.nth(1)).toHaveAttribute('aria-valuemax', '100')
  await expect(bars.nth(1)).toHaveAttribute('aria-valuenow', '100')
})

test('the state is announced, and the percentage at most once every 10%', async ({ page }) => {
  await startMigration(page)
  await waitForEnd(page)

  await expect(migrationState(page)).toHaveRole('status')
  await expect(page.locator('.migration-announcement')).toHaveRole('status')
  const tens = (await announcements(page)).map((text) => Math.floor(Number.parseInt(text, 10) / 10))
  expect(tens.length).toBeGreaterThan(5)
  expect(new Set(tens).size).toBe(tens.length)
  expect(tens.at(-1)).toBe(10)
})

test('the progress stays in view on a phone, above the list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 })
  await startMigration(page)
  await changeTimerSpeed(page, 1)
  const lastRow = stepRows(page).last()
  await expect(lastRow).not.toBeInViewport()

  await lastRow.scrollIntoViewIfNeeded()

  await expect(lastRow).toBeInViewport({ ratio: 1 })
  await expect(migrationState(page)).toBeInViewport({ ratio: 1 })
  await expect(jobBar(page)).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('progressbar').nth(1)).toBeInViewport({ ratio: 1 })
  const barBottom = await page
    .getByRole('progressbar')
    .nth(1)
    .evaluate((bar) => bar.getBoundingClientRect().bottom)
  const rowTop = await lastRow.evaluate((row) => row.getBoundingClientRect().top)
  expect(rowTop).toBeGreaterThan(barBottom)
})

test('the list is beside the progress on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await startMigration(page)
  await waitForEnd(page)

  const barBox = await jobBar(page).boundingBox()
  const rowBox = await stepRows(page).first().boundingBox()
  expect(rowBox?.x).toBeGreaterThan((barBox?.x ?? Infinity) + (barBox?.width ?? 0))
  expect(rowBox?.y).toBeLessThan((barBox?.y ?? 0) + 100)
})

test('nothing is cut off at 320 px, and nothing is green', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await startMigration(page)
  await changeTimerSpeed(page, 1)
  await expect(runningRow(page)).toHaveCount(1)
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  await changeTimerSpeed(page, 20)
  await waitForEnd(page)

  expect(await overflowingElements(page)).toEqual([])
  const percentageLineCount = await page
    .getByText('100%', { exact: true })
    .first()
    .evaluate((percentage) => {
      const text = document.createRange()
      text.selectNodeContents(percentage)
      return text.getClientRects().length
    })
  expect(percentageLineCount).toBe(1)
  await languageButton(page, 'Español').click()
  expect(await overflowingElements(page)).toEqual([])
})
