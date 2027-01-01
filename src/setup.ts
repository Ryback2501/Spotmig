import type { PageLanguage } from './i18n/page-language.ts'
import { loopbackPageAddress, redirectUri } from './page-address.ts'
import { LocalTextStorage } from './storage/local-text-storage.ts'
import type { Page } from './ui/page.ts'
import { setupScreen } from './ui/setup-screen.ts'
import { localhostScreen, signInMissingScreen } from './ui/text-screens.ts'

function showClientIdSetup(page: Page, pageLanguage: PageLanguage): void {
  const clientIdStorage = new LocalTextStorage('spotmig:client-id', () => localStorage)
  const setupValues = {
    redirectUri: redirectUri(location.href),
    firstClientId: clientIdStorage.text() ?? '',
  }
  const shownSetupScreen = setupScreen(pageLanguage, setupValues, (clientId) => {
    clientIdStorage.save(clientId)
    page.show('connect', shownSignInMissingScreen)
  })
  const shownSignInMissingScreen = signInMissingScreen(pageLanguage, () => {
    page.show('setup', shownSetupScreen)
  })
  page.show('setup', shownSetupScreen)
}

export function startSetup(page: Page, pageLanguage: PageLanguage): void {
  const pageAddressOnLoopback = loopbackPageAddress(location.href)
  if (pageAddressOnLoopback === null) {
    showClientIdSetup(page, pageLanguage)
  } else {
    page.show('setup', localhostScreen(pageAddressOnLoopback, pageLanguage))
  }
}
