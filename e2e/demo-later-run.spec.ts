import { expect, type Locator, type Page, test } from '@playwright/test'

import {
  button,
  currentStep,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
} from './demo-parts.ts'
import { FINAL_COUNTS, stepRows, waitForEnd } from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import { NEW_JOB_BUTTON, REPORT_BUTTON, REST_BUTTON, RETRY_BUTTON } from './result-parts.ts'
import {
  choice,
  openReview,
  planTotal,
  skippedRows,
  START_BUTTON,
  SUGGESTION_BUTTON,
} from './review-parts.ts'

const RETRY_WARNING = 'Some items failed'
const NEW_JOB_WARNING = 'Forget this migration?'
const REVIEW_HEADING = 'Choose what to migrate'

test.use({ viewport: { width: 320, height: 640 } })
test.setTimeout(60_000)

function warning(page: Page, name: string): Locator {
  return page.getByRole('dialog', { name })
}

function warningButton(page: Page, name: string): Locator {
  return page.getByRole('dialog').getByRole('button', { name })
}

async function migrateShortList(page: Page): Promise<void> {
  await openReview(page)
  await button(page, SUGGESTION_BUTTON).click()
  await button(page, START_BUTTON).click()
  await waitForEnd(page)
}

async function migrateRoadTrip(page: Page): Promise<void> {
  await openReview(page, './?demo&problem=refused-item')
  await button(page, SUGGESTION_BUTTON).click()
  await choice(page, 'Short list').uncheck()
  await choice(page, 'Road trip').check()
  await button(page, START_BUTTON).click()
  await waitForEnd(page)
}

async function migrateEverything(page: Page): Promise<void> {
  await openReview(page)
  await button(page, START_BUTTON).click()
  await waitForEnd(page)
}

test('after a small run, the review marks it as done and everything else is chosen', async ({
  page,
}) => {
  await migrateShortList(page)

  await button(page, REST_BUTTON).click()

  await expect(currentStep(page)).toHaveText(['Review'])
  await expect(page.getByRole('heading', { name: REVIEW_HEADING })).toBeFocused()
  await expect(choice(page, 'Short list')).toBeDisabled()
  await expect(choice(page, 'Short list')).not.toBeChecked()
  await expect(choice(page, 'Short list')).toHaveAccessibleName(/Done · 5 items$/)
  await expect(page.getByRole('checkbox')).toHaveCount(11)
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(10)
  await expect(choice(page, 'My playlists')).toHaveAccessibleName(/262 items/)
  await expect(planTotal(page)).toContainText('493 items: 490 to migrate, 3 skipped')
  await expect(planTotal(page)).toContainText('23 requests')
  await expect(skippedRows(page)).toHaveCount(3)
  expect(await overflowingElements(page)).toEqual([])
})

test('all my playlists are chosen together without the one that is done', async ({ page }) => {
  await migrateShortList(page)
  await button(page, REST_BUTTON).click()

  await choice(page, 'My playlists').uncheck()
  await expect(planTotal(page)).toContainText('231 items')
  await choice(page, 'My playlists').check()

  await expect(choice(page, 'Short list')).not.toBeChecked()
  await expect(choice(page, 'Focus')).toBeChecked()
  await expect(planTotal(page)).toContainText('493 items')
})

test('the rest ends with its own figures, and nothing is left for another run', async ({
  page,
}) => {
  await migrateShortList(page)
  await button(page, REST_BUTTON).click()
  await button(page, START_BUTTON).click()
  await expect(stepRows(page).filter({ hasText: 'Road trip' })).toBeVisible()
  await expect(stepRows(page).filter({ hasText: 'Short list' })).toHaveCount(0)

  await waitForEnd(page)

  await expect(page.getByText('490 migrated, 3 skipped, 0 failed of 493')).toBeVisible()
  const resultRows = page.getByRole('list', { name: 'What was migrated' }).getByRole('listitem')
  await expect(resultRows).toHaveCount(9)
  await expect(resultRows.filter({ hasText: 'Short list' })).toHaveCount(0)
  await expect(button(page, REST_BUTTON)).toHaveCount(0)
})

test('a category that is done cannot be chosen again', async ({ page }) => {
  await openReview(page)
  await button(page, SUGGESTION_BUTTON).click()
  await choice(page, 'Albums').check()
  await button(page, START_BUTTON).click()
  await waitForEnd(page)

  await button(page, REST_BUTTON).click()

  await expect(choice(page, 'Albums')).toBeDisabled()
  await expect(choice(page, 'Albums')).toHaveAccessibleName(/Done · 30 items$/)
  await expect(planTotal(page)).toContainText('463 items')
})

test('my playlists are marked as done together when none is left', async ({ page }) => {
  await openReview(page)
  await button(page, SUGGESTION_BUTTON).click()
  await choice(page, 'My playlists').check()
  await button(page, START_BUTTON).click()
  await waitForEnd(page)

  await button(page, REST_BUTTON).click()

  await expect(choice(page, 'My playlists')).toBeDisabled()
  await expect(choice(page, 'My playlists')).not.toBeChecked()
  await expect(choice(page, 'My playlists')).toHaveAccessibleName(/Done · 267 items$/)
  await expect(planTotal(page)).toContainText('231 items')
})

test('with failed items, a warning comes before the review, and cancelling keeps the retry', async ({
  page,
}) => {
  await migrateRoadTrip(page)
  await button(page, REST_BUTTON).focus()
  await page.keyboard.press('Enter')
  await expect(warning(page, RETRY_WARNING)).toContainText('only before the next migration starts')
  await expect(warning(page, RETRY_WARNING)).toContainText('no way back')
  await expect(warningButton(page, 'Cancel')).toBeFocused()
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])

  await page.keyboard.press('Enter')

  await expect(warning(page, RETRY_WARNING)).toBeHidden()
  await expect(button(page, REST_BUTTON)).toBeFocused()
  await button(page, RETRY_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Migrate'])
  await waitForEnd(page)
  await expect(page.getByText('248 migrated, 2 skipped, 0 failed of 250').first()).toBeVisible()
  await button(page, REST_BUTTON).click()
  await expect(page.getByRole('heading', { name: REVIEW_HEADING })).toBeVisible()
})

test('the warning about failed items offers the report, and goes on to the review', async ({
  page,
}) => {
  await migrateRoadTrip(page)
  await button(page, REST_BUTTON).click()
  const downloadStart = page.waitForEvent('download')

  await warningButton(page, REPORT_BUTTON).click()

  expect((await downloadStart).suggestedFilename()).toMatch(/^spotmig-report-.*\.json$/)
  await expect(warning(page, RETRY_WARNING)).toBeVisible()
  await warningButton(page, 'Go to the review').click()
  await expect(currentStep(page)).toHaveText(['Review'])
  await expect(choice(page, 'Road trip')).toHaveAccessibleName(/Done/)
  await expect(planTotal(page)).toContainText('248 items: 247 to migrate, 1 skipped')
})

test('cancelling a new job keeps the result, also with Escape', async ({ page }) => {
  await migrateEverything(page)
  await expect(button(page, REST_BUTTON)).toHaveCount(0)
  await button(page, NEW_JOB_BUTTON).click()
  await expect(warning(page, NEW_JOB_WARNING)).toContainText('will forget this migration')
  await expect(warning(page, NEW_JOB_WARNING)).toContainText('stays in the destination account')
  await expect(warning(page, NEW_JOB_WARNING)).toContainText('duplicates')
  expect(await overflowingElements(page)).toEqual([])

  await warningButton(page, 'Cancel').click()
  await expect(warning(page, NEW_JOB_WARNING)).toBeHidden()
  await button(page, NEW_JOB_BUTTON).click()
  await page.keyboard.press('Escape')

  await expect(warning(page, NEW_JOB_WARNING)).toBeHidden()
  await expect(currentStep(page)).toHaveText(['Result'])
  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
})

test('a new job starts with both accounts connected, and takes a new snapshot', async ({
  page,
}) => {
  await migrateEverything(page)
  await button(page, NEW_JOB_BUTTON).click()

  await warningButton(page, 'Forget it and start again').click()

  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(page.getByText('Connected: Demo Source (source)')).toBeVisible()
  await expect(page.getByText('Connected: Demo Destination (destination)')).toBeVisible()
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  await expect(button(page, REVIEW_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
  await button(page, REVIEW_BUTTON).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(11)
  await expect(planTotal(page)).toContainText('498 items')
  await button(page, START_BUTTON).click()
  await waitForEnd(page)
  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
})

test('the warnings and the done mark are translated', async ({ page }) => {
  await migrateRoadTrip(page)
  await languageButton(page, 'Español').click()

  await button(page, 'Empezar de nuevo con otra lectura').click()
  await expect(warning(page, '¿Olvidar esta migración?')).toContainText('duplicados')
  expect(await overflowingElements(page)).toEqual([])
  await warningButton(page, 'Cancelar').click()
  await button(page, 'Migrar el resto').click()
  await expect(warning(page, 'Algunos elementos han fallado')).toContainText(
    'antes de que empiece la siguiente migración',
  )
  expect(await overflowingElements(page)).toEqual([])
  await warningButton(page, 'Ir a la revisión').click()

  await expect(choice(page, 'Road trip')).toHaveAccessibleName(/Hecho · 250 elementos$/)
})
