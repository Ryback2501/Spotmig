import type { PageLanguage } from './i18n/page-language.ts'
import { loopbackAddress, redirectUri } from './page-address.ts'
import { LocalText } from './storage/local-text.ts'
import type { Page } from './ui/page.ts'
import { setupScreen } from './ui/setup-screen.ts'
import { localhostScreen, signInMissingScreen } from './ui/text-screens.ts'

function showClientIdSetup(page: Page, pageLanguage: PageLanguage): void {
  const storedClientId = new LocalText('spotmig:client-id', () => localStorage)
  const setupValues = {
    redirectUri: redirectUri(location.href),
    firstClientId: storedClientId.text() ?? '',
  }
  const setup = setupScreen(pageLanguage, setupValues, (clientId) => {
    storedClientId.save(clientId)
    page.show('connect', signInMissing)
  })
  const signInMissing = signInMissingScreen(pageLanguage, () => {
    page.show('setup', setup)
  })
  page.show('setup', setup)
}

export function startSetup(page: Page, pageLanguage: PageLanguage): void {
  const acceptedAddress = loopbackAddress(location.href)
  if (acceptedAddress === null) {
    showClientIdSetup(page, pageLanguage)
  } else {
    page.show('setup', localhostScreen(acceptedAddress, pageLanguage))
  }
}
