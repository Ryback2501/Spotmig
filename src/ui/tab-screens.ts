import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'
import { screenPanel } from './screen-panel.ts'

export function busyTabScreen(pageLanguage: PageLanguage): HTMLElement {
  const screen = screenPanel('busyTab.heading', pageLanguage)
  screen.append(localizedElement('p', 'busyTab.explanation', pageLanguage))
  return screen
}

export function freeTabScreen(pageLanguage: PageLanguage, useTab: () => void): HTMLElement {
  const screen = screenPanel('freeTab.heading', pageLanguage)
  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.append(mainButton('freeTab.use', pageLanguage, useTab))
  screen.append(localizedElement('p', 'freeTab.explanation', pageLanguage), actions)
  return screen
}
