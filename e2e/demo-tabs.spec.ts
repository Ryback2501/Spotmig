import { expect, type Page, test } from '@playwright/test'

import { button, connectBothAccounts } from './demo-parts.ts'
import {
  expectCompleteMigration,
  FINISH_TIMEOUT,
  jobBar,
  migrationState,
  PAUSE_BUTTON,
  RESUME_BUTTON,
  startMigration,
} from './migration-parts.ts'
import { languageButton, overflowingElements } from './page-parts.ts'
import { changeTimeSpeed } from './time-parts.ts'
import { hidePage, showPage } from './visibility-parts.ts'

const BUSY_HEADING = 'Open in another tab'
const USE_TAB_BUTTON = 'Use this tab'
const ONE_TAB_WARNING = /Use only one tab/

test.setTimeout(60_000)

async function recordScreen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const changes: string[] = []
    const record = (change: string): Promise<void> => {
      changes.push(change)
      return Promise.resolve()
    }
    const release = (): Promise<void> => record('let go')
    const request = (): Promise<unknown> => record('kept on').then(() => ({ release }))
    Object.assign(window, { screenChanges: changes })
    Object.defineProperty(navigator, 'wakeLock', { value: { request } })
  })
}

function screenChanges(page: Page): Promise<readonly string[]> {
  return page.evaluate((): readonly string[] => Reflect.get(window, 'screenChanges'))
}

test('a second tab cannot touch the job, and can be used once the first is closed', async ({
  page,
  context,
}) => {
  await startMigration(page)
  const secondPage = await context.newPage()
  await secondPage.goto('./?demo')

  await expect(secondPage.getByRole('heading', { name: BUSY_HEADING })).toBeVisible()
  await expect(secondPage.getByRole('main').getByRole('button')).toHaveCount(0)
  await expectCompleteMigration(page)
  await expect(secondPage.getByRole('heading', { name: BUSY_HEADING })).toBeVisible()
  await page.close()

  await expect(button(secondPage, USE_TAB_BUTTON)).toBeVisible({ timeout: 5000 })
  await expect(secondPage.locator(':focus')).toHaveRole('heading')
  await button(secondPage, USE_TAB_BUTTON).click()
  await expectCompleteMigration(secondPage)
})

test('reloading the only tab does not say that the job is open elsewhere', async ({ page }) => {
  await page.goto('./?demo')
  await connectBothAccounts(page)

  await page.reload()

  await connectBothAccounts(page)
  await expect(page.getByText(ONE_TAB_WARNING)).toHaveCount(0)
})

test('the message of the second tab fits at 320 px, in both languages', async ({
  page,
  context,
}) => {
  await page.goto('./?demo')
  await connectBothAccounts(page)
  const secondPage = await context.newPage()
  await secondPage.setViewportSize({ width: 320, height: 640 })
  await secondPage.goto('./?demo')

  await expect(secondPage.getByRole('heading', { name: BUSY_HEADING })).toBeVisible()
  expect(await overflowingElements(secondPage)).toEqual([])
  await languageButton(secondPage, 'Español').click()
  await expect(secondPage.getByRole('heading', { name: 'Abierta en otra pestaña' })).toBeVisible()
  expect(await overflowingElements(secondPage)).toEqual([])
  await page.close()
  await expect(button(secondPage, 'Usar esta pestaña')).toBeVisible({ timeout: 5000 })
  expect(await overflowingElements(secondPage)).toEqual([])
})

test('without locks, the page warns to use one tab, and the migration works', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await startMigration(page, './?demo&problem=no-locks')

  await expect(page.getByText(ONE_TAB_WARNING)).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
  await expectCompleteMigration(page)
  await expect(page.getByText(ONE_TAB_WARNING)).toBeVisible()
  await languageButton(page, 'Español').click()
  await expect(page.getByText(/Usa solo una pestaña/)).toBeVisible()
})

test('the screen is kept on only while the snapshot or the migration runs', async ({ page }) => {
  await recordScreen(page)
  await startMigration(page)
  await changeTimeSpeed(page, 3)
  await expect(jobBar(page)).not.toHaveAttribute('aria-valuenow', '0', FINISH_TIMEOUT)
  expect(await screenChanges(page)).toEqual(['kept on', 'let go', 'kept on'])

  await button(page, PAUSE_BUTTON).click()
  await expect(migrationState(page)).toHaveText('Paused')
  await expect.poll(() => screenChanges(page)).toHaveLength(4)
  await changeTimeSpeed(page, 20)
  await button(page, RESUME_BUTTON).click()
  await expectCompleteMigration(page)

  expect(await screenChanges(page)).toEqual([
    ...['kept on', 'let go', 'kept on', 'let go'],
    ...['kept on', 'let go'],
  ])
})

test('the screen is kept on again when I come back', async ({ page }) => {
  await recordScreen(page)
  await startMigration(page)
  await changeTimeSpeed(page, 1)
  expect(await screenChanges(page)).toEqual(['kept on', 'let go', 'kept on'])

  await hidePage(page)
  await showPage(page)

  expect(await screenChanges(page)).toEqual(['kept on', 'let go', 'kept on', 'kept on'])
  await button(page, PAUSE_BUTTON).click()
  await expect(migrationState(page)).toHaveText('Paused')
  await expect.poll(() => screenChanges(page)).toHaveLength(6)
  await hidePage(page)
  await showPage(page)
  expect(await screenChanges(page)).toHaveLength(6)
})

test('the screen is let go while an exhausted quota waits for me', async ({ page }) => {
  await recordScreen(page)
  await startMigration(page, './?demo&problem=quota-unknown')

  await expect(button(page, RESUME_BUTTON)).toBeVisible(FINISH_TIMEOUT)

  await expect.poll(() => screenChanges(page)).toEqual(['kept on', 'let go', 'kept on', 'let go'])
})

test('without a wake lock the demo runs normally, and says nothing about it', async ({ page }) => {
  await recordScreen(page)
  await startMigration(page, './?demo&problem=no-wake-lock')

  await expect(page.getByText(/screen/i)).toHaveCount(0)
  await expectCompleteMigration(page)

  await expect(page.getByText(/screen/i)).toHaveCount(0)
  expect(await screenChanges(page)).toEqual([])
})
