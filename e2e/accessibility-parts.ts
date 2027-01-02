import { AxeBuilder } from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'

import { controlNames, shownControls } from './control-parts.ts'

const EXTRA_TAB_PRESSES = 3

export async function accessibilityProblems(page: Page): Promise<readonly string[]> {
  const { violations } = await new AxeBuilder({ page }).setLegacyMode().analyze()
  return violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`))
}

async function markFocus(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const element of document.querySelectorAll('[data-focus]')) {
      element.removeAttribute('data-focus')
    }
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
  const pressCount = (await controls.count()) + EXTRA_TAB_PRESSES
  for (let press = 0; press < pressCount; press += 1) {
    await page.keyboard.press('Tab')
  }
}

export async function keyboardProblems(page: Page): Promise<readonly string[]> {
  const controls = shownControls(page).and(page.locator(':not([type="radio"]:not(:checked))'))
  await markFocus(page)
  await pressTabThrough(page, controls)
  const controlsWithHiddenFocus = controls.and(page.locator('[data-focus="hidden"]'))
  const unreachedControls = controls.and(page.locator(':not([data-focus])'))
  return [
    ...(await controlNames(unreachedControls)).map((name) => `${name} is not reached with Tab`),
    ...(await controlNames(controlsWithHiddenFocus)).map(
      (name) => `${name} does not show its focus`,
    ),
  ]
}
