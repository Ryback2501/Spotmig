import type { PageLanguage } from '../i18n/page-language.ts'
import type { SignInFailure } from '../spotify/sign-in-failure.ts'
import { mainButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'
import { screenPanel } from './screen-panel.ts'

export function signInFailureScreen(
  failure: SignInFailure,
  pageLanguage: PageLanguage,
  tryAgain: () => void,
): HTMLElement {
  const screen = screenPanel('signInFailure.heading', pageLanguage)
  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.append(mainButton('signInFailure.tryAgain', pageLanguage, tryAgain))
  screen.append(localizedElement('p', `signInFailure.${failure}`, pageLanguage), actions)
  return screen
}
