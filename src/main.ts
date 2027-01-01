import { startApp } from './app.ts'
import { startDemo } from './demo.ts'
import { demoAddress } from './demo-address.ts'
import { preferredLanguage } from './i18n/language.ts'
import { PageLanguage } from './i18n/page-language.ts'
import { LanguageStorage } from './storage/language-storage.ts'
import { Page } from './ui/page.ts'
import { unknownNameScreen } from './ui/text-screens.ts'

const languageStorage = new LanguageStorage(() => localStorage)
const firstLanguage = languageStorage.language() ?? preferredLanguage(navigator.languages)
const pageLanguage = new PageLanguage(firstLanguage, languageStorage)
const page = new Page(pageLanguage)
const address = demoAddress(new URLSearchParams(location.search))
if (address.kind !== 'no-demo') {
  page.markAsDemo()
}
switch (address.kind) {
  case 'no-demo':
    startApp(page, pageLanguage).catch((error: unknown) => {
      page.showFailure(error)
    })
    break
  case 'unknown-problem':
    page.show(
      'connect',
      unknownNameScreen('demo.unknownProblem.explanation', address.problemName, pageLanguage),
    )
    break
  case 'unknown-library':
    page.show(
      'connect',
      unknownNameScreen('demo.unknownLibrary.explanation', address.libraryName, pageLanguage),
    )
    break
  case 'demo':
    startDemo(page, pageLanguage, address).catch((error: unknown) => {
      page.showFailure(error)
    })
}
