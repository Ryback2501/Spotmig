import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { simulationReport } from '../scripts/sim/simulation.ts'
import {
  button,
  connectBothAccounts,
  currentStep,
  DOWNLOAD_BUTTON,
  READ_NAMES,
  recordedProgress,
  recordProgress,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
} from './demo-parts.ts'
import { languageButton } from './page-parts.ts'
import { changeTimeSpeed, REAL_TIME_SPEED, speedUpTime } from './time-parts.ts'

test.setTimeout(60_000)

let folder: string

test.beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'demo-snapshot-'))
})

test.afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

test('the snapshot is taken, downloaded and left for the review, all in the page', async ({
  page,
}) => {
  await speedUpTime(page)
  const requestedUrls: string[] = []
  page.on('request', (request) => requestedUrls.push(request.url()))
  await page.goto('./?demo')
  await connectBothAccounts(page)
  await changeTimeSpeed(page, REAL_TIME_SPEED)
  await recordProgress(page)
  const progressBar = page.getByRole('progressbar')
  const readRows = page.getByRole('list', { name: 'Already read' }).getByRole('listitem')

  await button(page, SNAPSHOT_BUTTON).click()

  await expect(currentStep(page)).toHaveText(['Snapshot'])
  await expect(progressBar).toHaveAttribute('aria-valuenow', '0')
  await expect(readRows).toHaveCount(1)
  await expect(readRows).toContainText(['Road trip'])
  await expect(button(page, DOWNLOAD_BUTTON)).toBeHidden()
  await changeTimeSpeed(page, 4)
  await expect(page.getByText('9 / 9')).toBeVisible(SNAPSHOT_TIMEOUT)
  await expect(page.getByText('100%')).toBeVisible()
  await expect(readRows).toContainText(READ_NAMES)
  const percentages = await recordedProgress(page)
  expect(percentages).toEqual([0, 11, 22, 33, 44, 55, 66, 77, 88, 100])

  const downloadStart = page.waitForEvent('download')
  await button(page, DOWNLOAD_BUTTON).click()
  const download = await downloadStart
  expect(download.suggestedFilename()).toMatch(/^spotmig-snapshot-\d{4}-\d{2}-\d{2}\.json$/)
  const downloadedText = await readFile(await download.path(), 'utf8')
  const exportedFile = join(folder, 'snapshot.json')
  await simulationReport(['snapshot', '--export', exportedFile])
  expect(downloadedText).toBe(await readFile(exportedFile, 'utf8'))
  expect(downloadedText).not.toContain('fake-token-')

  await button(page, REVIEW_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Review'])
  const { origin } = new URL(page.url())
  expect(requestedUrls.filter((url) => new URL(url).origin !== origin)).toEqual([])
})

test('switching the language during the snapshot keeps its progress', async ({ page }) => {
  await speedUpTime(page)
  await page.goto('./?demo')
  await changeTimeSpeed(page, 4)
  await connectBothAccounts(page)
  await recordProgress(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByText('3 / 9')).toBeVisible(SNAPSHOT_TIMEOUT)

  await languageButton(page, 'Español').click()

  await expect(currentStep(page)).toHaveText(['Lectura'])
  await expect(page.getByRole('listitem').filter({ hasText: 'Road trip' })).toBeVisible()
  await expect(page.getByText('33\u00a0%')).toBeVisible()
  await expect(page.getByText('Canciones que te gustan')).toBeVisible(SNAPSHOT_TIMEOUT)
  await expect(page.getByText('9 / 9')).toBeVisible(SNAPSHOT_TIMEOUT)
  const percentages = await recordedProgress(page)
  expect(percentages).toEqual(percentages.toSorted((one, other) => one - other))
})
