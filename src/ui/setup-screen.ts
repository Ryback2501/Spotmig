import type { PageLanguage } from '../i18n/page-language.ts'
import { ClientIdForm, type SavedClientId } from './client-id-form.ts'
import { RedirectUriCopyButton } from './redirect-uri-copy-button.ts'
import { localizedElement } from './localized-element.ts'
import { introductionScreen } from './text-screens.ts'

const DASHBOARD_URL = 'https://developer.spotify.com/dashboard'

interface SetupValues {
  readonly redirectUri: string
  readonly savedClientId: SavedClientId
}

function dashboardLink(pageLanguage: PageLanguage): HTMLElement {
  const link = localizedElement('a', 'instructions.dashboard', pageLanguage)
  link.className = 'text-link'
  link.href = DASHBOARD_URL
  link.target = '_blank'
  link.rel = 'noreferrer'
  return link
}

function redirectUriElements(redirectUri: string, pageLanguage: PageLanguage): readonly Node[] {
  const address = document.createElement('code')
  address.className = 'redirect-uri'
  address.textContent = redirectUri
  const copyButton = new RedirectUriCopyButton(pageLanguage, redirectUri)
  return [address, copyButton.element, copyButton.statusLine]
}

function instructionList(redirectUri: string, pageLanguage: PageLanguage): HTMLElement {
  const extraElementsByInstruction = {
    create: [dashboardLink(pageLanguage)],
    redirectUri: redirectUriElements(redirectUri, pageLanguage),
    webApi: [],
    accounts: [],
    clientId: [],
  } as const
  const list = document.createElement('ol')
  list.className = 'instructions'
  list.append(
    ...(['create', 'redirectUri', 'webApi', 'accounts', 'clientId'] as const).map((instruction) => {
      const item = document.createElement('li')
      item.append(
        localizedElement('p', `instructions.${instruction}`, pageLanguage),
        ...extraElementsByInstruction[instruction],
      )
      return item
    }),
  )
  pageLanguage.follow(() => {
    list.ariaLabel = pageLanguage.text('instructions.heading')
  })
  return list
}

export function setupScreen(
  pageLanguage: PageLanguage,
  { redirectUri, savedClientId }: SetupValues,
  acceptClientId: (clientId: string) => void,
): HTMLElement {
  const screen = introductionScreen(pageLanguage)
  screen.append(
    localizedElement('h3', 'instructions.heading', pageLanguage),
    localizedElement('p', 'instructions.purpose', pageLanguage),
    instructionList(redirectUri, pageLanguage),
    new ClientIdForm(pageLanguage, savedClientId, acceptClientId).element,
  )
  return screen
}
