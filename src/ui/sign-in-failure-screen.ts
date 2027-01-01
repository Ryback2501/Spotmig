import type { PageLanguage } from '../i18n/page-language.ts'
import type { SignInFailure } from '../spotify/sign-in-failure.ts'
import { mainButton, textButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'
import { screenPanel } from './screen-panel.ts'

export interface SignInFailureActions {
  tryAgain(): void
  readonly changeClientId: (() => void) | null
}

export function signInFailureScreen(
  failure: SignInFailure,
  pageLanguage: PageLanguage,
  { tryAgain, changeClientId }: SignInFailureActions,
): HTMLElement {
  const screen = screenPanel('signInFailure.heading', pageLanguage)
  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.append(mainButton('signInFailure.tryAgain', pageLanguage, tryAgain))
  if (changeClientId !== null) {
    actions.append(textButton('clientId.change', pageLanguage, changeClientId))
  }
  screen.append(localizedElement('p', `signInFailure.${failure}`, pageLanguage), actions)
  return screen
}
