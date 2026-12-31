import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'

export function localizedElement<TagName extends keyof HTMLElementTagNameMap>(
  tagName: TagName,
  key: TextKey,
  pageLanguage: PageLanguage,
): HTMLElementTagNameMap[TagName] {
  const element = document.createElement(tagName)
  pageLanguage.follow(() => {
    element.textContent = pageLanguage.text(key)
  })
  return element
}
