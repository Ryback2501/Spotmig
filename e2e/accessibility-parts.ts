import type { Page } from '@playwright/test'

export function accessibilityProblems(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => [])
}

export function keyboardProblems(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => [])
}
