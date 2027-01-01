import { expect, type Locator, type Page } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
} from './demo-parts.ts'

export const START_BUTTON = 'Start the migration'
export const SUGGESTION_BUTTON = 'Choose only this playlist'

export async function openReview(page: Page, address = './?demo'): Promise<void> {
  await page.addInitScript(() => {
    const originalSetTimeout = window.setTimeout.bind(window)
    Object.assign(window, {
      timerSpeed: 20,
      setTimeout: (handler: () => void, milliseconds = 0) =>
        originalSetTimeout(handler, milliseconds / Number(Reflect.get(window, 'timerSpeed'))),
    })
  })
  await page.goto(address)
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(button(page, REVIEW_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
  await button(page, REVIEW_BUTTON).click()
  await expect(page.getByRole('heading', { name: 'Choose what to migrate' })).toBeVisible()
}

export async function changeTimerSpeed(page: Page, timerSpeed: number): Promise<void> {
  await page.evaluate((speed) => {
    Object.assign(window, { timerSpeed: speed })
  }, timerSpeed)
}

export function choice(page: Page, name: string): Locator {
  return page.getByRole('checkbox', { name: new RegExp(`^${name}`) })
}

export function likedOrder(page: Page, name: string): Locator {
  return page.getByRole('radio', { name: new RegExp(`^${name}`) })
}

export function planTotal(page: Page): Locator {
  return page.getByRole('main').getByRole('status')
}

export function skippedRows(page: Page): Locator {
  return page.getByRole('list', { name: 'What will be skipped' }).getByRole('listitem')
}
