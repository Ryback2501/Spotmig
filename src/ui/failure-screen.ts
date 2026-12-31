import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'
import { screenPanel } from './screen-panel.ts'

export function failureScreen(message: string, pageLanguage: PageLanguage): HTMLElement {
  const screen = screenPanel('failure.heading', pageLanguage)
  screen.role = 'alert'
  const detail = document.createElement('p')
  pageLanguage.follow(() => {
    detail.textContent = pageLanguage.text('failure.detail', { message })
  })
  screen.append(localizedElement('p', 'failure.explanation', pageLanguage), detail)
  return screen
}
