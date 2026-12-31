import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'

export function screenPanel(headingKey: TextKey, pageLanguage: PageLanguage): HTMLElement {
  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.append(localizedElement('h2', headingKey, pageLanguage))
  return panel
}
