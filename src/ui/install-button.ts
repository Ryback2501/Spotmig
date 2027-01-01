import type { AppInstallation } from '../browser/app-installation.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { textButton } from './buttons.ts'
import { liveRegion, showLiveText } from './live-text.ts'

export class InstallButton {
  readonly element: HTMLButtonElement
  readonly statusLine = liveRegion('page-warning')
  private readonly pageLanguage: PageLanguage
  private status: 'not-refused' | 'refused' = 'not-refused'

  constructor(pageLanguage: PageLanguage, appInstallation: AppInstallation) {
    this.pageLanguage = pageLanguage
    this.element = textButton('install.button', pageLanguage, () => {
      appInstallation.start().catch(() => {
        this.showStatus('refused')
      })
    })
    this.element.hidden = true
    appInstallation.onChange(() => {
      this.element.hidden = !appInstallation.isOffered()
      this.showStatus('not-refused')
    })
    pageLanguage.follow(() => {
      this.showStatus(this.status)
    })
  }

  private showStatus(status: typeof this.status): void {
    this.status = status
    const statusText = status === 'refused' ? this.pageLanguage.text('install.refused') : ''
    showLiveText(this.statusLine, statusText)
  }
}
