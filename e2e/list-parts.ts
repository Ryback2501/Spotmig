import { expect, type Locator, type Page } from '@playwright/test'

import { button } from './demo-parts.ts'

export function openButton(page: Page, name: string): Locator {
  return button(page, `Look inside ${name}`)
}

export async function openList(page: Page, name: string): Promise<Locator> {
  await openButton(page, name).click()
  const dialog = page.getByRole('dialog', { name })
  await expect(dialog).toBeVisible()
  return dialog.getByRole('group', { name })
}

export function rowAt(list: Locator, position: number): Locator {
  return list.locator(`[aria-posinset="${position}"]`)
}

export function hiddenReasonCount(list: Locator, placeName: string): Promise<number> {
  return list.evaluate((element, longName) => {
    const rows = [...element.querySelectorAll('li')]
    for (const row of rows) {
      const placeLine = row.querySelector('.row-detail > div')
      if (placeLine !== null) {
        placeLine.textContent = `${longName} · position 5,000`
      }
    }
    return rows.filter((row) => {
      const reasonBox = row.querySelector('.row-detail > div:last-child')?.getBoundingClientRect()
      const detailBox = row.querySelector('.row-detail')?.getBoundingClientRect()
      const lowestVisible = Math.min(detailBox?.bottom ?? 0, row.getBoundingClientRect().bottom)
      return reasonBox === undefined || reasonBox.bottom > lowestVisible + 1
    }).length
  }, placeName)
}

export async function scrollToShare(list: Locator, share: number): Promise<void> {
  await list.evaluate((element, scrollShare) => {
    element.scrollTop = (element.scrollHeight - element.clientHeight) * scrollShare
  }, share)
  await nextFrames(list)
}

export function nextFrames(list: Locator): Promise<void> {
  return list.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve()
          })
        })
      }),
  )
}

export function visiblePositions(list: Locator): Promise<readonly number[]> {
  return list.evaluate((element) => {
    const { top, bottom } = element.getBoundingClientRect()
    return [...element.querySelectorAll('li')]
      .filter((row) => {
        const rowBox = row.getBoundingClientRect()
        return rowBox.bottom > top + 1 && rowBox.top < bottom - 1
      })
      .map((row) => Number(row.ariaPosInSet))
  })
}

export function rowTextsWhileScrolling(list: Locator): Promise<readonly string[]> {
  return list.evaluate(async (element) => {
    const textByPosition = new Map<number, string>()
    const lastScrollTop = element.scrollHeight - element.clientHeight
    for (let scrollTop = 0; scrollTop <= lastScrollTop + 300; scrollTop += 300) {
      element.scrollTop = scrollTop
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      for (const row of element.querySelectorAll('li')) {
        textByPosition.set(Number(row.ariaPosInSet), row.innerText.replaceAll(/\s+/g, ' ').trim())
      }
    }
    return [...textByPosition].toSorted(([one], [other]) => one - other).map(([, text]) => text)
  })
}

export function blankFrameCount(list: Locator): Promise<number> {
  return list.evaluate(async (element) => {
    const { top, bottom } = element.getBoundingClientRect()
    let blankCount = 0
    for (let frame = 0; frame < 90; frame += 1) {
      element.scrollTop += 400
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      const boxes = [...element.querySelectorAll('li')].map((row) => row.getBoundingClientRect())
      const firstTop = Math.min(...boxes.map((box) => box.top))
      const lastBottom = Math.max(...boxes.map((box) => box.bottom))
      if (firstTop > top + 1 || lastBottom < bottom - 1) {
        blankCount += 1
      }
    }
    return blankCount
  })
}
