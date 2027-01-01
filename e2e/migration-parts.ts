import { expect, type Locator, type Page } from '@playwright/test'

import { button } from './demo-parts.ts'
import { openReview, START_BUTTON } from './review-parts.ts'

export const FINISH_TIMEOUT = { timeout: 30_000 }
export const JOB_BAR = 'Whole migration'

interface ShownBar {
  readonly name: string
  readonly counts: string
  readonly percentage: number
}

export async function startMigration(page: Page, address = './?demo'): Promise<void> {
  await openReview(page, address)
  await recordMigration(page)
  await button(page, START_BUTTON).click()
}

export function migrationState(page: Page): Locator {
  return page.locator('.migration-state')
}

export function jobBar(page: Page, name = JOB_BAR): Locator {
  return page.getByRole('progressbar', { name, exact: true })
}

export function stepRows(page: Page): Locator {
  return page.getByRole('list', { name: 'Playlists and categories' }).getByRole('listitem')
}

export function runningRow(page: Page): Locator {
  return page.locator('[aria-current="true"]')
}

export async function waitForEnd(page: Page): Promise<void> {
  await expect(migrationState(page)).toHaveText('Finished', FINISH_TIMEOUT)
}

async function recordMigration(page: Page): Promise<void> {
  await page.evaluate(() => {
    const bars: { name: string | null; counts: string | null; percentage: number }[] = []
    const announcements: string[] = []
    const rows: string[] = []
    Object.assign(window, { shownBars: bars, announcements, shownRows: rows })
    new MutationObserver(() => {
      for (const bar of document.querySelectorAll('[role="progressbar"]')) {
        bars.push({
          name: bar.ariaLabel,
          counts: bar.ariaValueText,
          percentage: Number(bar.ariaValueNow),
        })
      }
      const announcement = document.querySelector('.migration-announcement')?.textContent ?? ''
      if (announcement !== '' && announcement !== announcements.at(-1)) {
        announcements.push(announcement)
      }
      const running = document.querySelector('[aria-current="true"]')?.textContent ?? ''
      if (running !== '' && running !== rows.at(-1)) {
        rows.push(running)
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    })
  })
}

export async function shownBars(page: Page, name: string): Promise<readonly ShownBar[]> {
  const bars = await page.evaluate((): readonly ShownBar[] => Reflect.get(window, 'shownBars'))
  return bars.filter((bar) => bar.name === name)
}

export function announcements(page: Page): Promise<readonly string[]> {
  return page.evaluate((): readonly string[] => Reflect.get(window, 'announcements'))
}

export function runningRowTexts(page: Page): Promise<readonly string[]> {
  return page.evaluate((): readonly string[] => Reflect.get(window, 'shownRows'))
}

export function countsIn({ counts }: ShownBar): readonly number[] {
  return (counts.match(/\d+/g) ?? []).map(Number)
}

export function loweredBars(bars: readonly ShownBar[]): readonly ShownBar[] {
  const figures = bars.map((bar) => [bar.percentage, ...countsIn(bar)])
  return bars.filter((_bar, index) =>
    figures[index]?.some((count, position) => count < (figures[index - 1]?.[position] ?? 0)),
  )
}
