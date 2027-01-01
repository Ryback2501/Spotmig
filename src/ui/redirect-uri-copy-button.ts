import type { PageLanguage } from '../i18n/page-language.ts'
import { textButton } from './buttons.ts'
import { liveRegion, showLiveText } from './live-text.ts'

export class RedirectUriCopyButton {
  readonly element: HTMLButtonElement
  readonly statusLine = liveRegion('copy-status')
  private readonly pageLanguage: PageLanguage
  private status: 'not-copied' | 'copied' | 'failed' = 'not-copied'

  constructor(pageLanguage: PageLanguage, redirectUri: string) {
    this.pageLanguage = pageLanguage
    this.element = textButton('copy.redirectUri', pageLanguage, () => {
      this.copy(redirectUri).then(
        () => {
          this.showStatus('copied')
        },
        () => {
          this.showStatus('failed')
        },
      )
    })
    pageLanguage.follow(() => {
      this.showStatus(this.status)
    })
  }

  private async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text)
  }

  private showStatus(status: typeof this.status): void {
    this.status = status
    this.statusLine.classList.toggle('is-error', status === 'failed')
    const statusText = status === 'not-copied' ? '' : this.pageLanguage.text(`copy.${status}`)
    showLiveText(this.statusLine, statusText)
  }
}
