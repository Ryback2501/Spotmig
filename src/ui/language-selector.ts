import { type Language, LANGUAGES } from '../i18n/language.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'

function languageButton(language: Language, pageLanguage: PageLanguage): HTMLButtonElement {
  const button = localizedElement('button', `language.${language}`, pageLanguage)
  button.type = 'button'
  button.lang = language
  button.addEventListener('click', () => {
    pageLanguage.choose(language)
  })
  pageLanguage.follow(() => {
    button.ariaPressed = String(pageLanguage.language() === language)
  })
  return button
}

export function languageSelector(pageLanguage: PageLanguage): HTMLElement {
  const selector = document.createElement('div')
  selector.className = 'language-selector'
  selector.role = 'group'
  selector.append(...LANGUAGES.map((language) => languageButton(language, pageLanguage)))
  pageLanguage.follow(() => {
    selector.ariaLabel = pageLanguage.text('language.label')
  })
  return selector
}
