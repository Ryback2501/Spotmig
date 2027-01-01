import type { Page } from '@playwright/test'

async function changeVisibility(page: Page, visibilityState: 'hidden' | 'visible'): Promise<void> {
  await page.evaluate((state) => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, visibilityState)
}

export async function hidePage(page: Page): Promise<void> {
  await changeVisibility(page, 'hidden')
}

export async function showPage(page: Page): Promise<void> {
  await changeVisibility(page, 'visible')
}

export async function suspendPage(page: Page, milliseconds: number): Promise<void> {
  await hidePage(page)
  await page.evaluate((duration) => {
    const suspensionEnd = performance.now() + duration
    while (performance.now() < suspensionEnd);
  }, milliseconds)
  await showPage(page)
}
