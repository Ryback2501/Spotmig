import { readFile } from 'node:fs/promises'

import { expect, type Locator, type Page, test } from '@playwright/test'

import { button, currentStep } from './demo-parts.ts'
import {
  FINAL_COUNTS,
  jobBar,
  migrationState,
  PAUSE_BUTTON,
  startMigration,
  waitForEnd,
} from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import { NEW_JOB_BUTTON, REPORT_BUTTON, RETRY_BUTTON } from './result-parts.ts'
import { changeTimeSpeed } from './time-parts.ts'

const COMPLETE_CHECK = 'Checked: every copied entry matches'
const COUNTRY_REASON = 'It may not be available in the country of the destination account'
const PROGRESS_NOTE = 'The listening progress of podcasts and audiobooks is not transferred.'
const ACCESS_NOTE = 'Remove the access of this app from both accounts'
const ACCESS_LINK = 'Open the apps page of Spotify'

test.use({ viewport: { width: 320, height: 640 } })
test.setTimeout(60_000)

function resultRows(page: Page): Locator {
  return page.getByRole('list', { name: 'What was migrated' }).getByRole('listitem')
}

function unmigratedRows(page: Page): Locator {
  return page.getByRole('list', { name: 'What was not migrated' }).getByRole('listitem')
}

function accessLink(page: Page, name = ACCESS_LINK): Locator {
  return page.getByRole('main').getByRole('link', { name })
}

async function finishMigration(page: Page, address?: string): Promise<void> {
  await startMigration(page, address)
  await waitForEnd(page)
}

async function pressWithKeyboard(page: Page, name: string): Promise<void> {
  await page.getByRole('heading', { name: 'Result', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(button(page, name)).toBeFocused()
  await page.keyboard.press('Enter')
}

async function downloadedReport(page: Page): Promise<string> {
  const downloadStart = page.waitForEvent('download')
  await page.keyboard.press('Enter')
  const download = await downloadStart
  expect(download.suggestedFilename()).toMatch(/^spotmig-report-\d{4}-\d{2}-\d{2}\.json$/)
  return readFile(await download.path(), 'utf8')
}

test('a normal migration ends with its figures, its checks, what was skipped and the reminders', async ({
  page,
}) => {
  await finishMigration(page)

  await expect(currentStep(page)).toHaveText(['Result'])
  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
  await expect(resultRows(page)).toHaveCount(10)
  await expect(resultRows(page).filter({ hasText: COMPLETE_CHECK })).toHaveCount(3)
  await expect(resultRows(page).filter({ hasText: 'Road trip' })).toContainText(
    '248 migrated, 2 skipped, 0 failed of 250',
  )
  await expect(resultRows(page).filter({ hasText: 'Liked Songs' })).toContainText(
    '119 migrated, 1 skipped, 0 failed of 120',
  )
  await expect(unmigratedRows(page)).toHaveCount(3)
  await expect(unmigratedRows(page).nth(0)).toContainText('Kitchen Recording')
  await expect(unmigratedRows(page).nth(0)).toContainText('Road trip · position 121')
  await expect(unmigratedRows(page).nth(0)).toContainText('Local file')
  await expect(unmigratedRows(page).nth(1)).toContainText('Road trip · position 201')
  await expect(unmigratedRows(page).nth(2)).toContainText('Liked Songs · position 31')
  await expect(unmigratedRows(page).nth(2)).toContainText('no longer available on Spotify')
  await expect(page.getByText(PROGRESS_NOTE)).toBeVisible()
  await expect(page.getByText(ACCESS_NOTE)).toBeVisible()
  await expect(accessLink(page)).toHaveAttribute('href', 'https://www.spotify.com/account/apps/')
  await expect(button(page, RETRY_BUTTON)).toHaveCount(0)
})

test('regional versions are counted in the check, and none is failed', async ({ page }) => {
  await finishMigration(page, './?demo&problem=regional')

  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
  await expect(resultRows(page).filter({ hasText: 'Road trip' })).toContainText(
    'Checked: 245 entries match, 3 are the same track in another regional version',
  )
  await expect(resultRows(page).filter({ hasText: COMPLETE_CHECK })).toHaveCount(2)
  await expect(unmigratedRows(page)).toHaveCount(3)
})

test('a refused item is listed, and after the retry a new summary has no failed item', async ({
  page,
}) => {
  await finishMigration(page, './?demo&problem=refused-item')
  await expect(page.getByText('494 migrated, 3 skipped, 1 failed of 498')).toBeVisible()
  await expect(unmigratedRows(page)).toHaveCount(4)
  await expect(unmigratedRows(page).nth(0)).toContainText('Hollow Carnival')
  await expect(unmigratedRows(page).nth(0)).toContainText('Road trip · position 58')
  await expect(unmigratedRows(page).nth(0)).toContainText('Spotify refused it')
  expect(await overflowingElements(page)).toEqual([])

  await changeTimeSpeed(page, 1)
  await pressWithKeyboard(page, RETRY_BUTTON)

  await expect(currentStep(page)).toHaveText(['Migrate'])
  await expect(migrationState(page)).toHaveText('Running')
  await expect(button(page, PAUSE_BUTTON)).toBeVisible()
  await expect(jobBar(page)).toHaveAttribute(
    'aria-valuetext',
    '494 migrated, 3 skipped, 1 failed of 498',
  )
  await expect(page.getByRole('progressbar')).toHaveCount(1)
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
  await changeTimeSpeed(page, 20)
  await waitForEnd(page)
  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
  await expect(unmigratedRows(page)).toHaveCount(3)
  await expect(button(page, RETRY_BUTTON)).toHaveCount(0)
})

test('episodes that the country does not have are listed, also after a retry', async ({ page }) => {
  await finishMigration(page, './?demo&problem=not-available')
  const unavailableEpisodes = unmigratedRows(page).filter({ hasText: COUNTRY_REASON })
  await expect(unavailableEpisodes).toHaveCount(2)
  await expect(unavailableEpisodes.nth(0)).toContainText('Episode 1: Midnight Highway')
  await expect(unavailableEpisodes.nth(0)).toContainText('Episodes · position 1')

  await pressWithKeyboard(page, RETRY_BUTTON)

  await expect(currentStep(page)).toHaveText(['Migrate'])
  await waitForEnd(page)
  await expect(unavailableEpisodes).toHaveCount(2)
  await expect(button(page, RETRY_BUTTON)).toBeVisible()
  await languageButton(page, 'Español').click()
  const rows = page.getByRole('list', { name: 'Lo que no se ha migrado' }).getByRole('listitem')
  await expect(rows.filter({ hasText: 'el país de la cuenta de destino' })).toHaveCount(2)
})

test('the downloaded report has the same numbers and items, and no token', async ({ page }) => {
  await finishMigration(page, './?demo&problem=refused-item')
  await page.getByRole('heading', { name: 'Result', exact: true }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(button(page, REPORT_BUTTON)).toBeFocused()

  const reportText = await downloadedReport(page)

  expect(reportText).not.toContain('fake-token-')
  expect(JSON.parse(reportText)).toMatchObject({
    figures: { migratedCount: 494, skippedCount: 3, failedCount: 1, totalCount: 498 },
    playlists: [
      {
        name: 'Road trip',
        figures: { migratedCount: 247, skippedCount: 2, failedCount: 1, totalCount: 250 },
        unmigratedItems: [
          { position: 57, itemName: 'Hollow Carnival', reason: 'rejected-by-spotify' },
          { position: 120, itemName: 'Kitchen Recording', reason: 'local-file' },
          { position: 200, itemName: null, reason: 'unavailable' },
        ],
      },
      { name: 'Short list' },
      { name: 'Focus' },
    ],
  })
})

test('a report that cannot be downloaded says why, and the result stays', async ({ page }) => {
  await finishMigration(page)
  await page.evaluate(() => {
    URL.createObjectURL = () => {
      throw new Error('the disk is full')
    }
  })

  await button(page, REPORT_BUTTON).click()

  await expect(page.getByText('The report could not be downloaded')).toContainText(
    'the disk is full',
  )
  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
})

test('another language translates every reason and reminder, but not the names', async ({
  page,
}) => {
  await finishMigration(page, './?demo&problem=refused-item')

  await languageButton(page, 'Español').focus()
  await page.keyboard.press('Enter')

  await expect(page.getByRole('heading', { name: 'Resultado', exact: true })).toBeVisible()
  await expect(page.getByText('494 migrados, 3 omitidos, 1 fallido de 498')).toBeVisible()
  const migratedRows = page.getByRole('list', { name: 'Lo que se ha migrado' })
  await expect(migratedRows).toContainText('Comprobada: todas las entradas copiadas coinciden')
  await expect(migratedRows).toContainText('Canciones que te gustan')
  const rows = page.getByRole('list', { name: 'Lo que no se ha migrado' }).getByRole('listitem')
  await expect(rows.nth(0)).toContainText('Hollow Carnival')
  await expect(rows.nth(0)).toContainText('Road trip · posición 58')
  await expect(rows.nth(0)).toContainText('Spotify lo ha rechazado')
  await expect(rows.nth(1)).toContainText('Kitchen Recording')
  await expect(rows.nth(1)).toContainText('Archivo local')
  await expect(rows.nth(2)).toContainText('Ya no está disponible en Spotify')
  await expect(page.getByText('progreso de escucha de los podcasts')).toBeVisible()
  await expect(page.getByText('Retira el acceso de esta app en las dos cuentas')).toBeVisible()
  await expect(accessLink(page, 'Abrir la página de apps de Spotify')).toBeVisible()
  await expect(button(page, 'Reintentar los elementos fallidos')).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
})

test('the result fits at 320 px, has no green, and every control is reached with Tab', async ({
  page,
}) => {
  await finishMigration(page, './?demo&problem=refused-item')

  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  await expect(page.getByRole('heading', { name: 'Result', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, RETRY_BUTTON)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, REPORT_BUTTON)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, NEW_JOB_BUTTON)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(accessLink(page)).toBeFocused()
  const linkBox = await accessLink(page).boundingBox()
  expect(linkBox?.height).toBeGreaterThanOrEqual(44)
})
