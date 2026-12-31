import type { AccountConnection } from '../engine/account-connections.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import type { Role } from '../spotify/spotify-request.ts'
import { mainButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'

type CardState = AccountConnection | { readonly status: 'not-connected' | 'connecting' }

const TEXT_GROUP_BY_ROLE = { SOURCE: 'connect.source', DESTINATION: 'connect.destination' } as const

export class AccountCard {
  readonly element = document.createElement('section')
  readonly connectButton: HTMLButtonElement
  private readonly pageLanguage: PageLanguage
  private readonly statusLine = document.createElement('p')
  private state: CardState = { status: 'not-connected' }

  constructor(role: Role, pageLanguage: PageLanguage, connect: () => void) {
    this.pageLanguage = pageLanguage
    const textGroup = TEXT_GROUP_BY_ROLE[role]
    this.connectButton = mainButton(`${textGroup}.button`, pageLanguage, () => {
      if (this.state.status !== 'connecting') {
        connect()
      }
    })
    this.statusLine.className = 'account-status'
    this.element.className = 'account-card'
    this.element.append(
      localizedElement('h3', `${textGroup}.heading`, pageLanguage),
      localizedElement('p', `${textGroup}.purpose`, pageLanguage),
      this.announcedStatus(),
      this.connectButton,
    )
    pageLanguage.follow(() => {
      this.statusLine.textContent = this.statusText()
    })
  }

  show(state: CardState): void {
    this.state = state
    this.statusLine.textContent = this.statusText()
    this.statusLine.classList.toggle('is-refused', state.status === 'same-account')
    this.connectButton.ariaDisabled = state.status === 'connecting' ? 'true' : null
    this.connectButton.hidden = state.status === 'connected'
  }

  private announcedStatus(): HTMLElement {
    const liveRegion = document.createElement('div')
    liveRegion.role = 'status'
    liveRegion.append(this.statusLine)
    return liveRegion
  }

  private statusText(): string {
    switch (this.state.status) {
      case 'not-connected':
        return ''
      case 'connecting':
        return this.pageLanguage.text('connect.connecting')
      case 'same-account':
        return this.pageLanguage.text('connect.sameAccount')
      case 'connected': {
        const { displayName, accountIds } = this.state.accountProfile
        return this.pageLanguage.text('connect.connected', {
          name: displayName,
          id: accountIds.userId,
        })
      }
    }
  }
}
