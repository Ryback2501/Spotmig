import { expect, type Locator, type Page, test } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  READ_NAMES,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
} from './demo-parts.ts'
import {
  FINAL_COUNTS,
  FINISH_TIMEOUT,
  JOB_BAR,
  jobBar,
  loweredBars,
  migrationState,
  runningRow,
  shownBars,
  shownSeconds,
  startMigration,
  stepRows,
  waitForEnd,
} from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import { changeTimeSpeed, speedUpTime } from './time-parts.ts'

const PAUSE_BUTTON = 'Pause'
const RESUME_BUTTON = 'Resume'

test.setTimeout(60_000)

function countdown(page: Page): Locator {
  return page.getByRole('timer')
}

async function waitForCountdown(page: Page): Promise<void> {
  await expect(countdown(page)).toBeVisible(FINISH_TIMEOUT)
  await changeTimeSpeed(page, 1)
}

async function startSnapshot(page: Page): Promise<void> {
  await speedUpTime(page)
  await page.goto('./?demo')
  await connectBothAccounts(page)
  await changeTimeSpeed(page, 3)
  await button(page, SNAPSHOT_BUTTON).click()
}

function readRows(page: Page): Locator {
  return page.getByRole('list', { name: 'Already read' }).getByRole('listitem')
}

async function expectCompleteMigration(page: Page): Promise<void> {
  await waitForEnd(page)
  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
  await expect(button(page, PAUSE_BUTTON)).toBeHidden()
  await expect(button(page, RESUME_BUTTON)).toBeHidden()
  await expect(countdown(page)).toBeHidden()
}

test('a paused migration stands still, and goes on to the end when it is resumed', async ({
  page,
}) => {
  await startMigration(page)
  await changeTimeSpeed(page, 3)
  await expect(jobBar(page)).not.toHaveAttribute('aria-valuenow', '0', FINISH_TIMEOUT)

  await button(page, PAUSE_BUTTON).click()

  await expect(migrationState(page)).toHaveText('Paused')
  await expect(runningRow(page)).toHaveCount(0)
  const pausedCounts = await jobBar(page).getAttribute('aria-valuetext')
  await page.waitForTimeout(500)
  await expect(jobBar(page)).toHaveAttribute('aria-valuetext', pausedCounts ?? '')
  await expect(migrationState(page)).toHaveText('Paused')

  await changeTimeSpeed(page, 20)
  await button(page, RESUME_BUTTON).click()

  await expectCompleteMigration(page)
  expect(loweredBars(await shownBars(page, JOB_BAR))).toEqual([])
  await expect(stepRows(page).filter({ hasText: 'Done' })).toHaveCount(10)
})

test('a paused snapshot goes on to the end when it is resumed', async ({ page }) => {
  await startSnapshot(page)
  await expect(readRows(page)).toHaveCount(2, SNAPSHOT_TIMEOUT)

  await button(page, PAUSE_BUTTON).click()

  await expect(page.locator('.job-state')).toHaveText('Paused')
  await expect(page.getByText('9 / 9')).toBeHidden()

  await changeTimeSpeed(page, 20)
  await button(page, RESUME_BUTTON).click()

  await expect(page.getByText('9 / 9')).toBeVisible(SNAPSHOT_TIMEOUT)
  await expect(readRows(page)).toHaveCount(9)
  await expect(readRows(page)).toContainText(READ_NAMES)
  await expect(button(page, PAUSE_BUTTON)).toBeHidden()
  await expect(button(page, RESUME_BUTTON)).toBeHidden()
})

test('a rate limit counts down from 30 seconds, and then the migration goes on by itself', async ({
  page,
}) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await waitForCountdown(page)

  await expect(migrationState(page)).toContainText('Waiting')
  await expect(countdown(page)).toHaveText(/^0:[0-3]\d left$/)
  const firstText = await countdown(page).textContent()
  await expect(countdown(page)).not.toHaveText(firstText ?? '')
  await changeTimeSpeed(page, 20)

  await expectCompleteMigration(page)
  const seconds = await shownSeconds(page)
  expect(seconds[0]).toBe(30)
  expect(seconds).toEqual(seconds.toSorted((one, other) => other - one))
  expect(seconds.length).toBeGreaterThan(5)
})

test('the bar of the step shows the playlist that waits, not the one before', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await waitForCountdown(page)

  await expect(runningRow(page)).toContainText('Short list')
  await expect(jobBar(page, 'Short list')).toHaveAttribute('aria-valuenow', '0')
  await button(page, PAUSE_BUTTON).click()

  await expect(migrationState(page)).toHaveText('Paused')
  await expect(jobBar(page, 'Short list')).toHaveAttribute('aria-valuenow', '0')
})

test('a pause during the countdown stops it at once', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await waitForCountdown(page)

  await button(page, PAUSE_BUTTON).click()

  await expect(migrationState(page)).toHaveText('Paused', { timeout: 1000 })
  await expect(countdown(page)).toBeHidden()

  await changeTimeSpeed(page, 20)
  await button(page, RESUME_BUTTON).click()

  await expectCompleteMigration(page)
})

test('a double click on Pause does not resume', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await waitForCountdown(page)

  await button(page, PAUSE_BUTTON).dblclick({ delay: 200 })

  await expect(migrationState(page)).toHaveText('Paused')
  await page.waitForTimeout(500)
  await expect(migrationState(page)).toHaveText('Paused')
})

test('holding Enter on Pause does not resume', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await waitForCountdown(page)
  await button(page, PAUSE_BUTTON).focus()

  await page.keyboard.down('Enter')
  await expect(migrationState(page)).toHaveText('Paused')
  await page.keyboard.down('Enter')

  await page.waitForTimeout(500)
  await expect(migrationState(page)).toHaveText('Paused')
  await page.keyboard.up('Enter')
  await page.keyboard.press('Enter')
  await expect(countdown(page)).toBeVisible()
})

test('holding Tab passes over the Pause button', async ({ page }) => {
  await startMigration(page)
  await changeTimeSpeed(page, 1)
  await languageButton(page, 'English').focus()

  await page.keyboard.down('Tab')
  await expect(button(page, PAUSE_BUTTON)).toBeFocused()
  await page.keyboard.down('Tab')

  await expect(button(page, PAUSE_BUTTON)).not.toBeFocused()
})

test('a rate limit that goes on stops the migration, and Resume finishes it', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit-repeated')

  await expect(migrationState(page)).toContainText('rate limit goes on', FINISH_TIMEOUT)
  await expect(migrationState(page)).toContainText('You can resume now')
  await button(page, RESUME_BUTTON).click()

  await expectCompleteMigration(page)
})

test('an exhausted quota says when to resume, and Resume does not work before', async ({
  page,
}) => {
  await startMigration(page, './?demo&problem=quota')
  await expect(migrationState(page)).toContainText('quota', FINISH_TIMEOUT)
  await changeTimeSpeed(page, 1)

  await expect(migrationState(page)).toContainText(
    /You can resume from \w+ \d+, \d{4}, \d+:\d\d:\d\d\s[AP]M/,
  )
  const resumeButton = button(page, RESUME_BUTTON)
  await expect(resumeButton).toBeDisabled()
  await resumeButton.focus()
  await page.keyboard.press('Enter')
  await expect(resumeButton).toBeDisabled()
  await expect(migrationState(page)).toContainText('quota')

  await changeTimeSpeed(page, 20)
  await expect(resumeButton).toBeEnabled()
  await expect(migrationState(page)).toContainText('You can resume now')
  await expect(resumeButton).toBeFocused()
  await page.keyboard.press('Enter')

  await expectCompleteMigration(page)
})

test('a quota with no time says so, and Resume works', async ({ page }) => {
  await startMigration(page, './?demo&problem=quota-unknown')

  await expect(migrationState(page)).toContainText('Spotify does not say', FINISH_TIMEOUT)
  await button(page, RESUME_BUTTON).click()

  await expectCompleteMigration(page)
})

test('the Pause button stays in reach on a phone, in the migration', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 })
  await startMigration(page)
  await changeTimeSpeed(page, 1)
  await expect(stepRows(page)).toHaveCount(10)

  await stepRows(page).last().scrollIntoViewIfNeeded()

  await expect(stepRows(page).last()).toBeInViewport({ ratio: 1 })
  await expect(button(page, PAUSE_BUTTON)).toBeInViewport({ ratio: 1 })
  await button(page, PAUSE_BUTTON).click()
  await expect(migrationState(page)).toHaveText('Paused')
})

test('the Pause button stays in reach on a phone, in the snapshot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 })
  await startSnapshot(page)
  await expect(readRows(page).nth(5)).toBeAttached(SNAPSHOT_TIMEOUT)
  await button(page, PAUSE_BUTTON).click()
  await expect(page.locator('.job-state')).toHaveText('Paused')
  const lastRow = readRows(page).last()

  await lastRow.scrollIntoViewIfNeeded()

  await expect(lastRow).toBeInViewport({ ratio: 1 })
  await expect(button(page, RESUME_BUTTON)).toBeInViewport({ ratio: 1 })
})

test('another language during the countdown translates it, and it goes on', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await waitForCountdown(page)

  await languageButton(page, 'Español').click()

  await expect(migrationState(page)).toContainText('En espera')
  await expect(countdown(page)).toHaveText(/^Quedan 0:[0-3]\d$/)
  const firstText = await countdown(page).textContent()
  await expect(countdown(page)).not.toHaveText(firstText ?? '')
  await expect(button(page, 'Pausar')).toBeVisible()
  await changeTimeSpeed(page, 20)
  await expect(migrationState(page)).toHaveText('Terminada', FINISH_TIMEOUT)
  await expect(page.getByText('495 migrados, 3 omitidos, 0 fallidos de 498')).toBeVisible()
})

test('pausing and resuming works with the keyboard, and the focus stays on the button', async ({
  page,
}) => {
  await startMigration(page)
  await changeTimeSpeed(page, 1)
  await button(page, PAUSE_BUTTON).focus()

  await page.keyboard.press('Enter')

  await expect(button(page, RESUME_BUTTON)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(button(page, PAUSE_BUTTON)).toBeFocused()
  await expect(migrationState(page)).toHaveText('Running')
})

test('the seconds are not announced, and the changes of state are', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await waitForCountdown(page)

  await expect(migrationState(page)).toHaveRole('status')
  await expect(migrationState(page)).not.toContainText(/\d/)
  await expect(page.getByRole('status').getByRole('timer')).toHaveCount(0)
})

test('the longest texts fit in 320 px in both languages, and nothing is green', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await startMigration(page, './?demo&problem=quota')
  await expect(migrationState(page)).toContainText('quota', FINISH_TIMEOUT)
  await changeTimeSpeed(page, 1)

  expect(await overflowingElements(page)).toEqual([])
  await languageButton(page, 'Español').click()
  await expect(migrationState(page)).toContainText('Puedes reanudar')
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  const buttonBox = await button(page, 'Reanudar').boundingBox()
  expect(buttonBox?.height).toBeGreaterThanOrEqual(44)
  expect(buttonBox?.width).toBeGreaterThanOrEqual(44)
})
