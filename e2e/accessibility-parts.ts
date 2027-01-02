import { AxeBuilder } from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'

import { controlNames, shownControls } from './control-parts.ts'

export async function accessibilityProblems(page: Page): Promise<readonly string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze()
  return violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))
}

async function markFocus(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.addEventListener('focusin', ({ target }) => {
      if (target instanceof Element) {
        const outlinedElements = [target, target.closest('label') ?? target]
        const isShown = outlinedElements.some(
          (element) => getComputedStyle(element).outlineStyle !== 'none',
        )
        target.setAttribute('data-focus', isShown ? 'shown' : 'hidden')
      }
    })
  })
}

async function pressTabThrough(page: Page, controls: Locator): Promise<void> {
  const pressCount = (await controls.count()) + 3
  for (let press = 0; press < pressCount; press += 1) {
    await page.keyboard.press('Tab')
  }
}

export async function keyboardProblems(page: Page): Promise<readonly string[]> {
  const controls = shownControls(page).and(page.locator(':not([type="radio"]:not(:checked))'))
  await markFocus(page)
  await pressTabThrough(page, controls)
  const hiddenFocus = controls.and(page.locator('[data-focus="hidden"]'))
  const passedControls = controls.and(page.locator(':not([data-focus])'))
  return [
    ...(await controlNames(passedControls)).map((name) => `${name} is not reached with Tab`),
    ...(await controlNames(hiddenFocus)).map((name) => `${name} does not show its focus`),
  ]
}
