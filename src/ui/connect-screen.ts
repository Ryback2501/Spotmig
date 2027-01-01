import type { AccountConnection, AccountConnections } from '../engine/account-connections.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import type { Role } from '../spotify/spotify-request.ts'
import { AccountCard } from './account-card.ts'
import { mainButton, textButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'
import { screenPanel } from './screen-panel.ts'

interface ConnectActions {
  startSnapshot(): void
  changeClientId: (() => void) | null
  reportSignInFailure(work: Promise<void>): void
}

export class ConnectScreen {
  readonly element: HTMLElement
  private readonly accountConnections: AccountConnections
  private readonly cardByRole: Readonly<Record<Role, AccountCard>>
  private readonly startButton: HTMLButtonElement
  private readonly changeClientIdButton: HTMLButtonElement | null = null

  constructor(
    pageLanguage: PageLanguage,
    accountConnections: AccountConnections,
    { startSnapshot, changeClientId, reportSignInFailure }: ConnectActions,
  ) {
    this.accountConnections = accountConnections
    const accountCard = (role: Role): AccountCard =>
      new AccountCard(role, pageLanguage, () => {
        reportSignInFailure(this.connect(role))
      })
    this.cardByRole = { SOURCE: accountCard('SOURCE'), DESTINATION: accountCard('DESTINATION') }
    this.startButton = mainButton('snapshot.start', pageLanguage, startSnapshot)
    const accountCards = document.createElement('div')
    accountCards.className = 'account-cards'
    accountCards.append(this.cardByRole.SOURCE.element, this.cardByRole.DESTINATION.element)
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(this.startButton)
    this.element = screenPanel('connect.heading', pageLanguage)
    if (changeClientId !== null) {
      this.element.append(
        localizedElement('p', 'connect.accountChoice', pageLanguage),
        localizedElement('p', 'connect.invalidClient', pageLanguage),
      )
      this.changeClientIdButton = textButton('clientId.change', pageLanguage, changeClientId)
      actions.append(this.changeClientIdButton)
    }
    this.element.append(accountCards, actions)
    this.allowNextActions()
  }

  async restoreConnections(): Promise<void> {
    await this.showConnection('SOURCE', this.accountConnections.restoreConnection('SOURCE'))
    await this.showConnection(
      'DESTINATION',
      this.accountConnections.restoreConnection('DESTINATION'),
    )
  }

  private async connect(role: Role): Promise<void> {
    await this.showConnection(role, this.accountConnections.connect(role))
    if (this.cardByRole[role].isConnected()) {
      this.nextButton().focus()
    }
  }

  private async showConnection(
    role: Role,
    pendingConnection: Promise<AccountConnection | null>,
  ): Promise<void> {
    const accountCard = this.cardByRole[role]
    accountCard.show({ status: 'connecting' })
    this.allowNextActions()
    accountCard.show((await pendingConnection) ?? { status: 'not-connected' })
    this.allowNextActions()
  }

  private allowNextActions(): void {
    const { SOURCE: sourceCard, DESTINATION: destinationCard } = this.cardByRole
    destinationCard.connectButton.disabled = !sourceCard.isConnected()
    this.startButton.disabled = !sourceCard.isConnected() || !destinationCard.isConnected()
    if (this.changeClientIdButton !== null) {
      this.changeClientIdButton.disabled =
        sourceCard.isConnecting() || destinationCard.isConnecting()
    }
  }

  private nextButton(): HTMLButtonElement {
    return this.startButton.disabled ? this.cardByRole.DESTINATION.connectButton : this.startButton
  }
}
