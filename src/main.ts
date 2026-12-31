import { startDemo } from './demo.ts'
import { demoAddress } from './demo-address.ts'
import { preferredLanguage } from './i18n/language.ts'
import { PageLanguage } from './i18n/page-language.ts'
import { LanguageStorage } from './storage/language-storage.ts'
import { Page } from './ui/page.ts'
import { introductionScreen, unknownProblemScreen } from './ui/text-screens.ts'

const languageStorage = new LanguageStorage(() => localStorage)
const firstLanguage = languageStorage.language() ?? preferredLanguage(navigator.languages)
const pageLanguage = new PageLanguage(firstLanguage, languageStorage)
const page = new Page(pageLanguage)
window.addEventListener('error', ({ message }) => {
  page.showFailure(message)
})
window.addEventListener('unhandledrejection', ({ reason }) => {
  page.showFailure(String(reason))
})
const address = demoAddress(new URLSearchParams(location.search))
if (address.kind !== 'no-demo') {
  page.showDemoLabel()
}
switch (address.kind) {
  case 'no-demo':
    page.show('setup', introductionScreen(pageLanguage))
    break
  case 'unknown-problem':
    page.show('connect', unknownProblemScreen(address.problemName, pageLanguage))
    break
  case 'demo':
    await startDemo(page, pageLanguage, address.problem)
}
