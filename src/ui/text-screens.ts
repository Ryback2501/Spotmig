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

export function unknownProblemScreen(problemName: string, pageLanguage: PageLanguage): HTMLElement {
  const screen = screenPanel('demo.unknownProblem.heading', pageLanguage)
  const explanation = document.createElement('p')
  pageLanguage.follow(() => {
    explanation.textContent = pageLanguage.text('demo.unknownProblem.explanation', {
      name: problemName,
    })
  })
  screen.append(explanation)
  return screen
}

export function reviewScreen(pageLanguage: PageLanguage): HTMLElement {
  const screen = screenPanel('review.heading', pageLanguage)
  screen.append(localizedElement('p', 'review.explanation', pageLanguage))
  return screen
}
