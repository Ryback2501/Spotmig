import type { AppUpdate } from '../browser/app-update.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton, textButton } from './buttons.ts'
import { liveRegion, showLiveText } from './live-text.ts'

const MILLISECONDS_BETWEEN_REFRESHES = 1000

interface UpdateMessageActions {
  onClose(): void
  reportError(error: unknown): void
}

export class UpdateMessage {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly appUpdate: AppUpdate
  private readonly actions: UpdateMessageActions
  private readonly statusLine = liveRegion('update-status')
  private readonly buttons = document.createElement('div')
  private readonly updateButton: HTMLButtonElement
  private status: 'hidden' | 'ready' | 'waiting' = 'hidden'
  private refreshTimer: number | undefined

  constructor(pageLanguage: PageLanguage, appUpdate: AppUpdate, actions: UpdateMessageActions) {
    this.pageLanguage = pageLanguage
    this.appUpdate = appUpdate
    this.actions = actions
    this.updateButton = mainButton('update.button', pageLanguage, () => {
      this.update()
    })
    const closeButton = textButton('update.close', pageLanguage, () => {
      this.close()
      actions.onClose()
    })
    this.buttons.className = 'actions'
    this.buttons.append(this.updateButton, closeButton)
    this.element.className = 'update-message'
    this.element.append(this.statusLine, this.buttons)
    pageLanguage.follow(() => {
      this.show(this.status)
    })
    appUpdate.onReady(() => {
      this.open()
    })
  }

  private open(): void {
    clearInterval(this.refreshTimer)
    this.refreshTimer = window.setInterval(() => {
      this.refresh()
    }, MILLISECONDS_BETWEEN_REFRESHES)
    this.refresh()
  }

  private close(): void {
    clearInterval(this.refreshTimer)
    this.refreshTimer = undefined
    this.show('hidden')
  }

  private refresh(): void {
    this.appUpdate.hasToWait().then(
      (hasToWait) => {
        this.showIfOpen(hasToWait ? 'waiting' : 'ready')
      },
      (error: unknown) => {
        this.waitAfter(error)
      },
    )
  }

  private update(): void {
    if (this.status === 'ready') {
      this.appUpdate.apply().catch((error: unknown) => {
        this.waitAfter(error)
      })
    }
  }

  private waitAfter(error: unknown): void {
    this.actions.reportError(error)
    this.showIfOpen('waiting')
  }

  private showIfOpen(status: 'ready' | 'waiting'): void {
    if (this.refreshTimer !== undefined) {
      this.show(status)
    }
  }

  private show(status: typeof this.status): void {
    this.status = status
    this.buttons.hidden = status === 'hidden'
    this.updateButton.ariaDisabled = status === 'waiting' ? 'true' : null
    showLiveText(
      this.statusLine,
      status === 'hidden' ? '' : this.pageLanguage.text(`update.${status}`),
    )
  }
}
