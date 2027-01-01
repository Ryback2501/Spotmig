import { expect, type Locator, type Page } from '@playwright/test'

import { button } from './demo-parts.ts'
import {
  countsIn,
  FINISH_TIMEOUT,
  jobBar,
  migrationState,
  RESUME_BUTTON,
} from './migration-parts.ts'

export const DISCARD_BUTTON = 'Discard'
export const CONFIRM_BUTTON = 'Discard the job'
export const CANCEL_BUTTON = 'Cancel'

export function discardButton(page: Page): Locator {
  return page.getByRole('main').getByRole('button', { name: DISCARD_BUTTON, exact: true })
}

export async function migratedCount(page: Page): Promise<number> {
  const counts = (await jobBar(page).getAttribute('aria-valuetext')) ?? ''
  return countsIn({ name: '', counts, percentage: 0 })[0] ?? NaN
}

export async function waitForMigrated(page: Page, count: number): Promise<void> {
  await expect
    .poll(() => migratedCount(page), { ...FINISH_TIMEOUT, intervals: [100] })
    .toBeGreaterThan(count)
}

export async function expectStoppedJob(page: Page): Promise<void> {
  await expect(migrationState(page)).toHaveText('Paused')
  await expect(button(page, RESUME_BUTTON)).toBeEnabled()
  await expect(discardButton(page)).toBeVisible()
}

export function storedKeys(page: Page): Promise<readonly string[]> {
  return page.evaluate(async () => {
    const databases = await indexedDB.databases()
    const keys = await Promise.all(
      databases.map(
        ({ name = '' }) =>
          new Promise<readonly string[]>((resolve) => {
            const opening = indexedDB.open(name)
            opening.addEventListener('success', () => {
              const reading = opening.result
                .transaction('records')
                .objectStore('records')
                .getAllKeys()
              reading.addEventListener('success', () => {
                opening.result.close()
                resolve(reading.result.map(String))
              })
            })
          }),
      ),
    )
    return keys.flat()
  })
}
