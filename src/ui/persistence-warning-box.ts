import type { PageLanguage } from '../i18n/page-language.ts'
import { textButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'

export function persistenceWarningBox(pageLanguage: PageLanguage, close: () => void): HTMLElement {
  const explanation = localizedElement('p', 'persistenceWarning.explanation', pageLanguage)
  explanation.className = 'page-warning'
  explanation.role = 'alert'
  const box = document.createElement('div')
  box.className = 'persistence-warning'
  box.append(explanation, textButton('persistenceWarning.close', pageLanguage, close))
  return box
}
