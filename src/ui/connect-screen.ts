import type { AccountConnections } from '../engine/account-connections.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import type { Role } from '../spotify/spotify-request.ts'
import { AccountCard } from './account-card.ts'
import { mainButton } from './buttons.ts'
import { screenPanel } from './screen-panel.ts'

interface ConnectActions {
  startSnapshot(): void
  showFailure(error: unknown): void
}

export class ConnectScreen {
  readonly element: HTMLElement
  private readonly accountConnections: AccountConnections
  private readonly sourceCard: AccountCard
  private readonly destinationCard: AccountCard
  private readonly startButton: HTMLButtonElement

  constructor(
    pageLanguage: PageLanguage,
    accountConnections: AccountConnections,
    { startSnapshot, showFailure }: ConnectActions,
  ) {
    this.accountConnections = accountConnections
    this.startButton = mainButton('snapshot.start', pageLanguage, startSnapshot)
    this.startButton.disabled = true
    this.sourceCard = new AccountCard('SOURCE', pageLanguage, () => {
      this.connectSource().catch(showFailure)
    })
    this.destinationCard = new AccountCard('DESTINATION', pageLanguage, () => {
      this.connectDestination().catch(showFailure)
    })
    this.destinationCard.connectButton.disabled = true
    const accountCards = document.createElement('div')
    accountCards.className = 'account-cards'
    accountCards.append(this.sourceCard.element, this.destinationCard.element)
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(this.startButton)
    this.element = screenPanel('connect.heading', pageLanguage)
    this.element.append(accountCards, actions)
  }

  private connectSource(): Promise<void> {
    return this.connect('SOURCE', this.sourceCard, this.destinationCard.connectButton)
  }

  private connectDestination(): Promise<void> {
    return this.connect('DESTINATION', this.destinationCard, this.startButton)
  }

  private async connect(
    role: Role,
    accountCard: AccountCard,
    nextButton: HTMLButtonElement,
  ): Promise<void> {
    accountCard.show({ status: 'connecting' })
    const accountConnection = await this.accountConnections.connect(role)
    accountCard.show(accountConnection)
    if (accountConnection.status === 'connected') {
      nextButton.disabled = false
      nextButton.focus()
    }
  }
}
