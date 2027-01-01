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
  showFailure(error: unknown): void
}

export class ConnectScreen {
  readonly element: HTMLElement
  private readonly accountConnections: AccountConnections
  private readonly cardByRole: Readonly<Record<Role, AccountCard>>
  private readonly startButton: HTMLButtonElement

  constructor(
    pageLanguage: PageLanguage,
    accountConnections: AccountConnections,
    { startSnapshot, changeClientId, showFailure }: ConnectActions,
  ) {
    this.accountConnections = accountConnections
    const accountCard = (role: Role): AccountCard =>
      new AccountCard(role, pageLanguage, () => {
        this.connect(role).catch(showFailure)
      })
    this.cardByRole = { SOURCE: accountCard('SOURCE'), DESTINATION: accountCard('DESTINATION') }
    this.startButton = mainButton('snapshot.start', pageLanguage, startSnapshot)
    this.allowNextActions()
    const accountCards = document.createElement('div')
    accountCards.className = 'account-cards'
    accountCards.append(this.cardByRole.SOURCE.element, this.cardByRole.DESTINATION.element)
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(this.startButton)
    this.element = screenPanel('connect.heading', pageLanguage)
    if (changeClientId !== null) {
      this.element.append(localizedElement('p', 'connect.accountChoice', pageLanguage))
      actions.append(textButton('clientId.change', pageLanguage, changeClientId))
    }
    this.element.append(accountCards, actions)
  }

  async showSavedConnections(): Promise<void> {
    await this.showConnection('SOURCE', this.accountConnections.savedConnection('SOURCE'))
    await this.showConnection('DESTINATION', this.accountConnections.savedConnection('DESTINATION'))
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
  }

  private nextButton(): HTMLButtonElement {
    return this.startButton.disabled ? this.cardByRole.DESTINATION.connectButton : this.startButton
  }
}
