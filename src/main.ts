import { startApp } from './app.ts'
import { AppInstallation } from './browser/app-installation.ts'
import { NetworkStatus } from './browser/network-status.ts'
import { RunningJobs } from './browser/running-jobs.ts'
import { startDemo } from './demo.ts'
import { demoAddress } from './demo-address.ts'
import { preferredLanguage } from './i18n/language.ts'
import { PageLanguage } from './i18n/page-language.ts'
import { LanguageStorage } from './storage/language-storage.ts'
import { Page } from './ui/page.ts'
import { unknownNameScreen } from './ui/text-screens.ts'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./service-worker.js').catch((error: unknown) => {
    console.warn('The app will not open without a connection:', error)
  })
}
const languageStorage = new LanguageStorage(() => localStorage)
const firstLanguage = languageStorage.language() ?? preferredLanguage(navigator.languages)
const pageLanguage = new PageLanguage(firstLanguage, languageStorage)
const page = new Page(
  pageLanguage,
  new NetworkStatus(navigator, window),
  new AppInstallation(navigator, window),
)
const runningJobs = new RunningJobs('locks' in navigator ? navigator.locks : null)
const address = demoAddress(new URLSearchParams(location.search))
if (address.kind !== 'no-demo') {
  page.markAsDemo()
}
switch (address.kind) {
  case 'no-demo':
    page.reportFailure(startApp(page, pageLanguage, runningJobs))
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
    page.reportFailure(startDemo(page, pageLanguage, { options: address, runningJobs }))
}
