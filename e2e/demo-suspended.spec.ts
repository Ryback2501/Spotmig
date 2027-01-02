import { expect, type Page, test } from '@playwright/test'

import { button } from './demo-parts.ts'
import {
  countdown,
  expectCompleteMigration,
  FINISH_TIMEOUT,
  migrationState,
  PAUSE_BUTTON,
  RESUME_BUTTON,
  shownJobStates,
  startMigration,
} from './migration-parts.ts'
import { languageButton, overflowingElements } from './page-parts.ts'
import { expectStoppedJob, migratedCount, waitForMigrated } from './reload-parts.ts'
import { openReview, START_BUTTON } from './review-parts.ts'
import { changeTimeSpeed, REAL_TIME_SPEED } from './time-parts.ts'
import { hidePage, showPage, suspendPage } from './visibility-parts.ts'

const ADVICE = [
  'Keep the app open and the screen on until the migration ends.',
  'Phones stop the app in the background. When you come back, it goes on.',
  'Do not change anything in either account until the migration ends.',
]
const SPANISH_ADVICE = [
  'Deja la app abierta y la pantalla encendida hasta que termine la migración.',
  'Los móviles paran la app cuando está en segundo plano. Al volver, continúa.',
  'No cambies nada en ninguna de las dos cuentas hasta que termine la migración.',
]

test.setTimeout(60_000)

async function countChange(page: Page): Promise<number> {
  const countBefore = await migratedCount(page)
  await page.waitForTimeout(1000)
  return (await migratedCount(page)) - countBefore
}

async function startSuspendedMigration(page: Page): Promise<number> {
  await startMigration(page, './?demo&problem=suspended')
  await waitForMigrated(page, 0)
  await expect.poll(() => countChange(page), FINISH_TIMEOUT).toBe(0)
  const stoppedCount = await migratedCount(page)
  expect(stoppedCount).toBeLessThan(495)
  return stoppedCount
}

async function secondsLeft(page: Page): Promise<number> {
  return Number(/^0:(\d\d) left$/.exec((await countdown(page).textContent()) ?? '')?.[1])
}

test('a migration whose answer never came goes on by itself when I come back', async ({ page }) => {
  await startSuspendedMigration(page)

  await hidePage(page)
  await showPage(page)

  await expectCompleteMigration(page)
  await expect(page.getByText('every copied entry matches')).toHaveCount(3)
  expect(await shownJobStates(page)).not.toContain('Paused')
})

test('a migration that I paused before leaving is paused when I come back', async ({ page }) => {
  await startSuspendedMigration(page)
  await button(page, PAUSE_BUTTON).click()

  await hidePage(page)
  await showPage(page)

  await expect(migrationState(page)).toHaveText('Paused', FINISH_TIMEOUT)
  await page.waitForTimeout(1000)
  await expect(migrationState(page)).toHaveText('Paused')
  await button(page, RESUME_BUTTON).click()
  await expectCompleteMigration(page)
})

test('a migration that waits for me still waits when I come back', async ({ page }) => {
  await startMigration(page, './?demo&problem=quota-unknown')
  await expect(migrationState(page)).toContainText('quota', FINISH_TIMEOUT)
  const stoppedCount = await migratedCount(page)

  await suspendPage(page, 1000)
  await page.waitForTimeout(1000)

  await expect(migrationState(page)).toContainText('quota')
  expect(await migratedCount(page)).toBe(stoppedCount)
  await button(page, RESUME_BUTTON).click()
  await expectCompleteMigration(page)
})

test('a migration that waits for its answer can be reloaded and resumed', async ({ page }) => {
  const stoppedCount = await startSuspendedMigration(page)

  await page.reload()

  await expectStoppedJob(page)
  expect(await migratedCount(page)).toBeGreaterThanOrEqual(stoppedCount)
  await button(page, RESUME_BUTTON).click()
  await expectCompleteMigration(page)
})

test('the countdown is right after 20 seconds away', async ({ page }) => {
  await startMigration(page, './?demo&problem=rate-limit')
  await changeTimeSpeed(page, 4)
  await expect(countdown(page)).toBeVisible(FINISH_TIMEOUT)
  const secondsBefore = await secondsLeft(page)

  await suspendPage(page, 5000)
  await changeTimeSpeed(page, REAL_TIME_SPEED)

  await expect.poll(() => secondsLeft(page)).toBeLessThanOrEqual(secondsBefore - 20)
  expect(await secondsLeft(page)).toBeGreaterThanOrEqual(secondsBefore - 24)
  await changeTimeSpeed(page, 20)
  await expectCompleteMigration(page)
})

test('a suspension in the middle of the migration does not change what is copied', async ({
  page,
}) => {
  await startMigration(page)
  await changeTimeSpeed(page, 3)
  await waitForMigrated(page, 0)

  await suspendPage(page, 4000)
  await changeTimeSpeed(page, 20)

  await expectCompleteMigration(page)
  await expect(page.getByText('every copied entry matches')).toHaveCount(3)
})

test('the review says how to keep the migration safe, right before its button', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openReview(page)
  const advice = page.getByRole('list', { name: 'Until it ends' }).getByRole('listitem')

  await expect(advice).toHaveText(ADVICE)
  const adviceBox = await advice.last().boundingBox()
  const buttonBox = await button(page, START_BUTTON).boundingBox()
  expect(adviceBox?.y).toBeLessThan(buttonBox?.y ?? 0)
  expect(await overflowingElements(page)).toEqual([])

  await languageButton(page, 'Español').click()
  await expect(
    page.getByRole('list', { name: 'Hasta que termine' }).getByRole('listitem'),
  ).toHaveText(SPANISH_ADVICE)
  expect(await overflowingElements(page)).toEqual([])
})
