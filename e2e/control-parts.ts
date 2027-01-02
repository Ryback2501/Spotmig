import type { Locator, Page } from '@playwright/test'

const USED_AREA = 'body:not(:has(dialog[open])), dialog[open]'
const CONTROL =
  'a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, [tabindex="0"]'

export function shownControls(page: Page): Locator {
  return page.locator(USED_AREA).locator(CONTROL).filter({ visible: true })
}

export function controlNames(controls: Locator): Promise<readonly string[]> {
  return controls.evaluateAll((elements) =>
    elements.map((element) => {
      const text = (element.closest('label') ?? element).textContent
      const name = (element.ariaLabel ?? text).replaceAll(/\s+/g, ' ').trim()
      return `${element.localName} "${name}"`
    }),
  )
}
