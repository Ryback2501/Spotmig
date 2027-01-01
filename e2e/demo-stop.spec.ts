import { expect, type Page, test } from '@playwright/test'

import { button } from './demo-parts.ts'
import {
  expectCompleteMigration,
  FINISH_TIMEOUT,
  migrationState,
  PAUSE_BUTTON,
  RESUME_BUTTON,
  runningRow,
  shownBars,
  startMigration,
} from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'

const SIGN_IN_BUTTON = 'Sign in'
const ROAD_TRIP_COUNTS = '248 migrated, 2 skipped, 0 failed of 250'

test.use({ viewport: { width: 320, height: 640 } })
test.setTimeout(60_000)

async function expectSpanish(page: Page, text: string, buttonName: string): Promise<void> {
  expect(await overflowingElements(page)).toEqual([])
  await languageButton(page, 'Español').focus()
  await page.keyboard.press('Enter')
  await expect(migrationState(page)).toContainText(text)
  await expect(button(page, buttonName)).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
  await languageButton(page, 'English').focus()
  await page.keyboard.press('Enter')
}

async function pressNextButton(page: Page, name: string): Promise<void> {
  await page.getByRole('heading', { name: 'Migration', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(button(page, name)).toBeFocused()
  await page.keyboard.press('Enter')
}

async function expectSameResult(page: Page): Promise<void> {
  await expectCompleteMigration(page)
  const roadTripBars = await shownBars(page, 'Road trip')
  expect(roadTripBars.at(-1)?.counts).toBe(ROAD_TRIP_COUNTS)
}

test('a lost connection is explained, and Resume finishes the migration', async ({ page }) => {
  await startMigration(page, './?demo&problem=connection')

  await expect(migrationState(page)).toContainText('no connection to Spotify', FINISH_TIMEOUT)
  await expect(migrationState(page)).toContainText('or Spotify is not working')
  await expect(runningRow(page)).toHaveCount(0)
  await expectSpanish(page, 'no hay conexión con Spotify', 'Reanudar')
  await pressNextButton(page, RESUME_BUTTON)

  await expectSameResult(page)
})

test('a refused account is named, with the place where it is missing', async ({ page }) => {
  await startMigration(page, './?demo&problem=forbidden')

  await expect(migrationState(page)).toContainText('the destination account', FINISH_TIMEOUT)
  await expect(migrationState(page)).toContainText('refused')
  await expect(migrationState(page)).toContainText('User Management')
  await expectSpanish(page, 'la cuenta de destino', 'Reanudar')
  await pressNextButton(page, RESUME_BUTTON)

  await expectSameResult(page)
})

test('the account that must sign in is named, and after it the migration goes on by itself', async ({
  page,
}) => {
  await startMigration(page, './?demo&problem=sign-in')

  await expect(migrationState(page)).toContainText('the destination account', FINISH_TIMEOUT)
  await expect(migrationState(page)).toContainText('sign in again')
  await expect(button(page, RESUME_BUTTON)).toBeHidden()
  await expectSpanish(page, 'la cuenta de destino', 'Iniciar sesión')
  await pressNextButton(page, SIGN_IN_BUTTON)

  await expect(button(page, PAUSE_BUTTON)).toBeFocused()
  await expectSameResult(page)
  await expect(button(page, SIGN_IN_BUTTON)).toBeHidden()
})

test('another error shows its number, and Resume finishes the migration', async ({ page }) => {
  await startMigration(page, './?demo&problem=error')

  await expect(migrationState(page)).toContainText('error 400', FINISH_TIMEOUT)
  await expectSpanish(page, 'con el error 400', 'Reanudar')
  await pressNextButton(page, RESUME_BUTTON)

  await expectSameResult(page)
})

test('the reason of a stop is announced, and it is written in red, never in green', async ({
  page,
}) => {
  await startMigration(page, './?demo&problem=forbidden')
  await expect(migrationState(page)).toContainText('User Management', FINISH_TIMEOUT)

  await expect(migrationState(page)).toHaveRole('status')
  await expect(migrationState(page)).toHaveCSS('color', 'rgb(255, 128, 128)')
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
})
