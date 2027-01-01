import type { Locator, Page } from '@playwright/test'

export const PAGE_ADDRESS = 'http://127.0.0.1:4173/Spotmig/'

export function languageButton(page: Page, name: 'Español' | 'English'): Locator {
  return page.getByRole('banner').getByRole('button', { name })
}

export async function textLines(page: Page): Promise<readonly string[]> {
  const texts = await page.locator('main, footer').allInnerTexts()
  return texts.flatMap((text) => text.split('\n')).filter((line) => line !== '')
}

export function overflowingElements(page: Page): Promise<readonly string[]> {
  return page.evaluate(() =>
    [document.documentElement, ...document.body.querySelectorAll('*')]
      .filter((element) => {
        const { left, right } = element.getBoundingClientRect()
        const isCut = element.clientWidth > 0 && element.scrollWidth > element.clientWidth
        return isCut || left < 0 || right > document.documentElement.clientWidth
      })
      .map((element) => element.outerHTML.slice(0, 80)),
  )
}

export function shownColours(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const colours = [document.documentElement, ...document.body.querySelectorAll('*')].flatMap(
      (element) =>
        [getComputedStyle(element), getComputedStyle(element, '::before')].flatMap((style) => [
          style.color,
          style.backgroundColor,
          style.borderTopColor,
          style.outlineColor,
        ]),
    )
    return [...new Set(colours)]
  })
}

export function isGreen(colour: string): boolean {
  const [red = 0, green = 0, blue = 0] = (colour.match(/[\d.]+/g) ?? []).map(Number)
  return green > red && green > blue
}
