import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'

export function textButton(
  key: TextKey,
  pageLanguage: PageLanguage,
  act: () => void,
): HTMLButtonElement {
  const button = localizedElement('button', key, pageLanguage)
  button.type = 'button'
  button.addEventListener('click', act)
  return button
}

export function mainButton(
  key: TextKey,
  pageLanguage: PageLanguage,
  act: () => void,
): HTMLButtonElement {
  const button = textButton(key, pageLanguage, act)
  button.className = 'main-button'
  return button
}
