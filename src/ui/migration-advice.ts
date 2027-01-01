import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'

const ADVICE_KEYS = ['advice.keepOpen', 'advice.background', 'advice.accounts'] as const

export function migrationAdvice(pageLanguage: PageLanguage): HTMLElement {
  const list = document.createElement('ul')
  list.append(...ADVICE_KEYS.map((key) => localizedElement('li', key, pageLanguage)))
  pageLanguage.follow(() => {
    list.ariaLabel = pageLanguage.text('advice.heading')
  })
  const advice = document.createElement('div')
  advice.className = 'migration-advice'
  advice.append(localizedElement('h3', 'advice.heading', pageLanguage), list)
  return advice
}
