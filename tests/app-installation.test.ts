import { expect, it } from 'vitest'

import { AppInstallation } from '../src/browser/app-installation.ts'

const COMPUTER = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', maxTouchPoints: 0 }
const MAC = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 }
const IPHONE = {
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)',
  maxTouchPoints: 5,
}
const IPAD = { userAgent: 'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X)', maxTouchPoints: 5 }
const IPAD_AS_MAC = {
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  maxTouchPoints: 5,
}
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9)', maxTouchPoints: 5 }

class FakeWindow extends EventTarget {
  readonly prompts: string[] = []
  private readonly displayMode: string

  constructor(displayMode: string) {
    super()
    this.displayMode = displayMode
  }

  matchMedia(query: string): { readonly matches: boolean } {
    return { matches: query === `(display-mode: ${this.displayMode})` }
  }

  offerInstalling(): Event {
    const prompt = (): Promise<void> => {
      this.prompts.push('asked')
      return Promise.resolve()
    }
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })
    this.dispatchEvent(offer)
    return offer
  }
}

it('is offered only after the browser offers it, in place of the notice of the browser', () => {
  const browserWindow = new FakeWindow('browser')
  const appInstallation = new AppInstallation(COMPUTER, browserWindow)
  const wasOffered = appInstallation.isOffered()

  const offer = browserWindow.offerInstalling()

  expect(wasOffered).toBe(false)
  expect(appInstallation.isOffered()).toBe(true)
  expect(offer.defaultPrevented).toBe(true)
})

it('uses an offer only once', async () => {
  const browserWindow = new FakeWindow('browser')
  const appInstallation = new AppInstallation(COMPUTER, browserWindow)
  browserWindow.offerInstalling()

  await appInstallation.start()
  await appInstallation.start()

  expect(browserWindow.prompts).toEqual(['asked'])
  expect(appInstallation.isOffered()).toBe(false)
})

it('is no longer offered once the app is installed', () => {
  const browserWindow = new FakeWindow('browser')
  const appInstallation = new AppInstallation(COMPUTER, browserWindow)
  const offeredStates: boolean[] = []
  appInstallation.onChange(() => {
    offeredStates.push(appInstallation.isOffered())
  })

  browserWindow.offerInstalling()
  browserWindow.dispatchEvent(new Event('appinstalled'))

  expect(offeredStates).toEqual([true, false])
})

it('is not offered in the installed app', () => {
  const browserWindow = new FakeWindow('standalone')
  const appInstallation = new AppInstallation(COMPUTER, browserWindow)

  browserWindow.offerInstalling()

  expect(appInstallation.isOffered()).toBe(false)
})

it.each([
  ['an iPhone', IPHONE, true],
  ['an iPad', IPAD, true],
  ['an iPad that says it is a Mac', IPAD_AS_MAC, true],
  ['a Mac', MAC, false],
  ['a computer', COMPUTER, false],
  ['an Android phone', ANDROID, false],
])('on %s, tells whether it is done by hand', (_name, device, isDoneByHand) => {
  const appInstallation = new AppInstallation(device, new FakeWindow('browser'))

  expect(appInstallation.isDoneByHand()).toBe(isDoneByHand)
})

it('is not done by hand in the installed app of an iPhone', () => {
  const appInstallation = new AppInstallation(IPHONE, new FakeWindow('standalone'))

  expect(appInstallation.isDoneByHand()).toBe(false)
})
