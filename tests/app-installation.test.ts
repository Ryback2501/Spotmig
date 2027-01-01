import { expect, it } from 'vitest'

import { AppInstallation } from '../src/browser/app-installation.ts'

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
  const appInstallation = new AppInstallation(browserWindow)
  const wasOffered = appInstallation.isOffered()

  const offer = browserWindow.offerInstalling()

  expect(wasOffered).toBe(false)
  expect(appInstallation.isOffered()).toBe(true)
  expect(offer.defaultPrevented).toBe(true)
})

it('uses an offer only once', async () => {
  const browserWindow = new FakeWindow('browser')
  const appInstallation = new AppInstallation(browserWindow)
  browserWindow.offerInstalling()

  await appInstallation.start()
  await appInstallation.start()

  expect(browserWindow.prompts).toEqual(['asked'])
  expect(appInstallation.isOffered()).toBe(false)
})

it('is no longer offered once the app is installed', () => {
  const browserWindow = new FakeWindow('browser')
  const appInstallation = new AppInstallation(browserWindow)
  const offers: boolean[] = []
  appInstallation.onChange(() => {
    offers.push(appInstallation.isOffered())
  })

  browserWindow.offerInstalling()
  browserWindow.dispatchEvent(new Event('appinstalled'))

  expect(offers).toEqual([true, false])
})

it('is not offered in the installed app', () => {
  const browserWindow = new FakeWindow('standalone')
  const appInstallation = new AppInstallation(browserWindow)

  browserWindow.offerInstalling()

  expect(appInstallation.isOffered()).toBe(false)
})
