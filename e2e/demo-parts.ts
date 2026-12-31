import { expect, type Locator, type Page } from '@playwright/test'

export const SOURCE_BUTTON = 'Connect the source account'
export const DESTINATION_BUTTON = 'Connect the destination account'
export const SNAPSHOT_BUTTON = 'Take the snapshot'
export const DOWNLOAD_BUTTON = 'Download the snapshot'
export const REVIEW_BUTTON = 'Continue to the review'
export const SNAPSHOT_TIMEOUT = { timeout: 30_000 }
export const READ_NAMES = [
  'Road trip',
  'Short list',
  'Focus',
  'Liked Songs',
  'Albums',
  'Artists',
  'Podcasts',
  'Episodes',
  'Audiobooks',
]

export function button(page: Page, name: string): Locator {
  return page.getByRole('main').getByRole('button', { name })
}

export function currentStep(page: Page): Locator {
  return page.locator('[aria-current="step"]')
}

export async function connectBothAccounts(page: Page): Promise<void> {
  await button(page, SOURCE_BUTTON).click()
  await button(page, DESTINATION_BUTTON).click()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
}

export async function recordProgress(page: Page): Promise<void> {
  await page.evaluate(() => {
    const values: string[] = []
    Object.assign(window, { progressValues: values })
    new MutationObserver(() => {
      const value = document.querySelector('[role="progressbar"]')?.ariaValueNow
      if (typeof value === 'string' && value !== values.at(-1)) {
        values.push(value)
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true })
  })
}

export function recordedProgress(page: Page): Promise<readonly number[]> {
  return page.evaluate(() => {
    const values: unknown = Reflect.get(window, 'progressValues')
    return Array.isArray(values) ? values.map(Number) : []
  })
}
