import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'
import { screenPanel } from './screen-panel.ts'

export function introductionScreen(pageLanguage: PageLanguage): HTMLElement {
  const screen = screenPanel('introduction.heading', pageLanguage)
  screen.append(
    localizedElement('p', 'introduction.contents', pageLanguage),
    localizedElement('p', 'introduction.safety', pageLanguage),
  )
  return screen
}

export function unknownNameScreen(
  explanationKey: TextKey,
  name: string,
  pageLanguage: PageLanguage,
): HTMLElement {
  const screen = screenPanel('demo.unknown.heading', pageLanguage)
  const explanation = document.createElement('p')
  pageLanguage.follow(() => {
    explanation.textContent = pageLanguage.text(explanationKey, { name })
  })
  screen.append(explanation)
  return screen
}

export function migrationScreen(pageLanguage: PageLanguage): HTMLElement {
  const screen = screenPanel('migration.heading', pageLanguage)
  screen.append(localizedElement('p', 'migration.explanation', pageLanguage))
  return screen
}
