import type { Page } from '@playwright/test'

export function layoutProblems(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => [])
}
