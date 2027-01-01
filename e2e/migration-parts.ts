import { expect, type Locator, type Page } from '@playwright/test'

import { button } from './demo-parts.ts'
import { openReview, START_BUTTON } from './review-parts.ts'

export const PAUSE_BUTTON = 'Pause'
export const RESUME_BUTTON = 'Resume'
export const FINISH_TIMEOUT = { timeout: 30_000 }
export const JOB_BAR = 'Whole migration'
export const FINAL_COUNTS = '495 migrated, 3 skipped, 0 failed of 498'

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
  return page.locator('.job-state')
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

export async function waitForEnd(page: Page, resultHeading = 'Result'): Promise<void> {
  const heading = page.getByRole('heading', { name: resultHeading, exact: true })
  await expect(heading).toBeVisible(FINISH_TIMEOUT)
}

export function countdown(page: Page): Locator {
  return page.getByRole('timer')
}

export async function expectCompleteMigration(page: Page): Promise<void> {
  await waitForEnd(page)
  await expect(page.getByText(FINAL_COUNTS)).toBeVisible()
  await expect(button(page, PAUSE_BUTTON)).toBeHidden()
  await expect(button(page, RESUME_BUTTON)).toBeHidden()
  await expect(countdown(page)).toBeHidden()
}

async function recordMigration(page: Page): Promise<void> {
  await page.evaluate(() => {
    const bars: { name: string | null; counts: string | null; percentage: number }[] = []
    const announcements: string[] = []
    const rows: string[] = []
    const countdowns: string[] = []
    const processedRowCounts: number[] = []
    const jobStates: string[] = []
    Object.assign(window, {
      ...{ shownBars: bars, announcements, shownRows: rows, countdowns },
      ...{ processedRowCounts, jobStates },
    })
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
      const countdown = document.querySelector('[role="timer"]:not([hidden])')?.textContent ?? ''
      if (countdown !== '' && countdown !== countdowns.at(-1)) {
        countdowns.push(countdown)
      }
      const jobState = document.querySelector('.job-state')?.textContent ?? ''
      if (jobState !== '') {
        jobStates.push(jobState)
        processedRowCounts.push(document.querySelectorAll('.job-step-row.is-processed').length)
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

export function processedRowCounts(page: Page): Promise<readonly number[]> {
  return page.evaluate((): readonly number[] => Reflect.get(window, 'processedRowCounts'))
}

export function shownJobStates(page: Page): Promise<readonly string[]> {
  return page.evaluate((): readonly string[] => Reflect.get(window, 'jobStates'))
}

export async function shownSeconds(page: Page): Promise<readonly number[]> {
  const countdowns = await page.evaluate((): readonly string[] => Reflect.get(window, 'countdowns'))
  return countdowns.map((countdown) => Number(/^0:(\d\d) left$/.exec(countdown)?.[1]))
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
