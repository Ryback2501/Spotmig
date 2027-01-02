import { expect, type Page, test } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  currentStep,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import {
  expectCompleteMigration,
  FINISH_TIMEOUT,
  migrationState,
  PAUSE_BUTTON,
  RESUME_BUTTON,
  startMigration,
  stepRows,
} from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import {
  CANCEL_BUTTON,
  CONFIRM_BUTTON,
  discardButton,
  expectStoppedJob,
  migratedCount,
  storedKeys,
  waitForMigrated,
} from './reload-parts.ts'
import { openReview, START_BUTTON } from './review-parts.ts'
import { changeTimeSpeed, speedUpTime } from './time-parts.ts'

test.setTimeout(90_000)

async function reloadDuringMigration(page: Page, address = './?demo'): Promise<number> {
  await openReview(page, address)
  await changeTimeSpeed(page, 3)
  await button(page, START_BUTTON).click()
  await waitForMigrated(page, 0)
  const countBefore = await migratedCount(page)
  await page.reload()
  await expectStoppedJob(page)
  return countBefore
}

test('a reload in the middle of the migration waits for Resume, and then ends complete', async ({
  page,
}) => {
  const countBefore = await reloadDuringMigration(page)

  const countAfter = await migratedCount(page)
  expect(countAfter).toBeGreaterThanOrEqual(countBefore)
  expect(countAfter).toBeLessThan(495)
  await expect(currentStep(page)).toHaveText(['Migrate'])
  await expect(stepRows(page)).toHaveCount(10)
  await page.waitForTimeout(1500)
  expect(await migratedCount(page)).toBe(countAfter)
  await button(page, RESUME_BUTTON).click()
  await expect(discardButton(page)).toBeHidden()
  await expectCompleteMigration(page)
})

test('a reload in the middle of the snapshot goes on from there', async ({ page }) => {
  await speedUpTime(page)
  await page.goto('./?demo')
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByRole('list').getByText('Road trip')).toBeVisible()

  await page.reload()

  await expectStoppedJob(page)
  await expect(currentStep(page)).toHaveText(['Snapshot'])
  await expect(page.getByRole('list').getByText('Road trip')).toBeVisible()
  await expect(page.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow', '0')
  await button(page, RESUME_BUTTON).click()
  await expect(page.getByText('9 / 9')).toBeVisible(SNAPSHOT_TIMEOUT)
})

test('ten reloads during one migration still end with everything migrated', async ({ page }) => {
  await reloadDuringMigration(page)
  for (let reloadCount = 1; reloadCount < 10; reloadCount += 1) {
    await changeTimeSpeed(page, 2)
    await button(page, RESUME_BUTTON).click()
    await expect(migrationState(page)).toHaveText('Running')
    await page.waitForTimeout(800)
    await page.reload()
    await expectStoppedJob(page)
  }

  await button(page, RESUME_BUTTON).click()

  await expectCompleteMigration(page)
})

test('an exhausted quota still waits for the same time after a reload', async ({ page }) => {
  await startMigration(page, './?demo&problem=quota')
  await expect(migrationState(page)).toContainText('You can resume from', FINISH_TIMEOUT)
  await changeTimeSpeed(page, 1)
  const stateBefore = (await migrationState(page).textContent()) ?? ''

  await page.reload()

  await expect(migrationState(page)).toHaveText(stateBefore)
  await expect(button(page, RESUME_BUTTON)).toBeDisabled()
  await expect(migrationState(page)).toContainText('You can resume now', FINISH_TIMEOUT)
  await button(page, RESUME_BUTTON).click()
  await expectCompleteMigration(page)
})

test('Discard asks first, and then forgets the job but not the sign-ins', async ({ page }) => {
  await reloadDuringMigration(page)

  await discardButton(page).click()
  await expect(page.getByRole('dialog')).toContainText('stays in the destination account')
  await page.getByRole('button', { name: CANCEL_BUTTON }).click()
  await expectStoppedJob(page)
  await page.reload()
  await expectStoppedJob(page)
  await discardButton(page).click()
  await page.getByRole('button', { name: CONFIRM_BUTTON }).click()

  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
  expect(await storedKeys(page)).toEqual([])
  await page.reload()
  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
})

test('Discard is hidden as soon as a job starts or goes on', async ({ page }) => {
  await openReview(page)
  await page.reload()
  await changeTimeSpeed(page, 1)
  await button(page, START_BUTTON).click()
  await expect(button(page, PAUSE_BUTTON)).toBeVisible()
  expect(await discardButton(page).isVisible()).toBe(false)
  await changeTimeSpeed(page, 20)
  await waitForMigrated(page, 0)
  await page.reload()
  await expectStoppedJob(page)
  await changeTimeSpeed(page, 1)

  const resumeText = await button(page, RESUME_BUTTON).evaluate((element: HTMLElement) => {
    element.click()
    return element.textContent
  })

  expect(resumeText).toBe('Resuming…')
  expect(await discardButton(page).isVisible()).toBe(false)
})

test('a migration after a discarded one is complete, also with a reload', async ({ page }) => {
  await reloadDuringMigration(page)
  await discardButton(page).click()
  await page.getByRole('button', { name: CONFIRM_BUTTON }).click()
  await button(page, SNAPSHOT_BUTTON).click()
  await button(page, 'Continue to the review').click(SNAPSHOT_TIMEOUT)
  await button(page, START_BUTTON).click()
  await waitForMigrated(page, 0)

  await page.reload()
  await expectStoppedJob(page)
  await button(page, RESUME_BUTTON).click()

  await expectCompleteMigration(page)
})

test('after the snapshot, a reload opens the review, which can discard the job', async ({
  page,
}) => {
  await openReview(page)

  await page.reload()

  await expect(currentStep(page)).toHaveText(['Review'])
  await expect(button(page, START_BUTTON)).toBeEnabled()
  await discardButton(page).click()
  await page.getByRole('button', { name: CONFIRM_BUTTON }).click()
  await expect(currentStep(page)).toHaveText(['Connect'])
})

test('a finished migration opens at its result', async ({ page }) => {
  await startMigration(page)
  await expectCompleteMigration(page)

  await page.reload()

  await expect(currentStep(page)).toHaveText(['Result'])
  await expectCompleteMigration(page)
  await expect(button(page, 'Start again with a new snapshot')).toBeEnabled()
})

test('a job of a newer version is not touched, and the page says to update', async ({ page }) => {
  await openReview(page)
  const keysBefore = await storedKeys(page)

  await page.goto('./?demo&problem=newer-job')

  await expect(page.getByRole('heading', { name: 'The app must be updated' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
  expect(await storedKeys(page)).toEqual(keysBefore)
  await page.goto('./?demo')
  await expect(currentStep(page)).toHaveText(['Review'])
})

test('a browser that cannot keep data says so, and no job starts', async ({ page }) => {
  await page.goto('./?demo&problem=no-storage')

  await expect(page.getByRole('heading', { name: 'This browser cannot keep data' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
})

test('the large library keeps a job of its own', async ({ page }) => {
  await openReview(page)

  await page.goto('./?demo&library=large')

  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
  await page.goto('./?demo')
  await expect(currentStep(page)).toHaveText(['Review'])
})

test('the old job is translated, fits at 320 px and works with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await reloadDuringMigration(page)

  await languageButton(page, 'Español').click()

  await expect(migrationState(page)).toHaveText('En pausa')
  await expect(page.getByRole('main')).toContainText('Canciones que te gustan')
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  const discard = page.getByRole('main').getByRole('button', { name: 'Descartar', exact: true })
  await discard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('¿Descartar este trabajo?')
  expect(await overflowingElements(page)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Reanudar' }).press('Enter')
  await expect(migrationState(page)).toHaveText('En marcha')
})
