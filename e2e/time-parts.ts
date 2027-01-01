import type { Page } from '@playwright/test'

export async function speedUpTime(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const originalSetTimeout = window.setTimeout.bind(window)
    let timeSpeed = 20
    let shownTime = Number(sessionStorage.getItem('shown-time') ?? Date.now())
    let realTime = performance.now()
    Date.now = () => Math.floor(shownTime + (performance.now() - realTime) * timeSpeed)
    addEventListener('pagehide', () => {
      sessionStorage.setItem('shown-time', String(Date.now()))
    })
    Object.assign(window, {
      setTimeout: (handler: () => void, milliseconds = 0) =>
        originalSetTimeout(handler, milliseconds / timeSpeed),
      changeTimeSpeed: (speed: number) => {
        shownTime = Date.now()
        realTime = performance.now()
        timeSpeed = speed
      },
    })
  })
}

export async function changeTimeSpeed(page: Page, timeSpeed: number): Promise<void> {
  await page.evaluate((speed) => {
    const change: (speed: number) => void = Reflect.get(window, 'changeTimeSpeed')
    change(speed)
  }, timeSpeed)
}
