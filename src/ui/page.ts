import { APP_NAME } from '../app-name.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { languageSelector } from './language-selector.ts'
import { localizedElement } from './localized-element.ts'
import { stepList } from './step-list.ts'

function pageHeader(pageLanguage: PageLanguage): HTMLElement {
  const header = document.createElement('header')
  const appName = document.createElement('h1')
  appName.textContent = APP_NAME
  header.append(appName, languageSelector(pageLanguage))
  return header
}

function introduction(pageLanguage: PageLanguage): HTMLElement {
  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.append(
    localizedElement('h2', 'introduction.heading', pageLanguage),
    localizedElement('p', 'introduction.contents', pageLanguage),
    localizedElement('p', 'introduction.safety', pageLanguage),
  )
  return panel
}

export function showPage(pageLanguage: PageLanguage): void {
  const main = document.createElement('main')
  main.append(stepList('setup', pageLanguage), introduction(pageLanguage))
  const footer = document.createElement('footer')
  footer.append(localizedElement('p', 'affiliation.notice', pageLanguage))
  document.body.append(pageHeader(pageLanguage), main, footer)
  pageLanguage.follow(() => {
    document.title = pageLanguage.text('page.title')
    document.documentElement.lang = pageLanguage.language()
  })
}
