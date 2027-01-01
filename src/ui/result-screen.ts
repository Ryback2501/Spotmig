import type { FinalReport, ReportNote } from '../engine/final-report.ts'
import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton } from './buttons.ts'
import { DownloadButton } from './download-button.ts'
import { figuresText } from './figures-text.ts'
import { localizedElement } from './localized-element.ts'
import { migratedRows, unmigratedRows } from './result-rows.ts'
import { rowList } from './row-contents.ts'
import { screenPanel } from './screen-panel.ts'

const APP_ACCESS_URL = 'https://www.spotify.com/account/apps/'

export class ResultScreen {
  readonly element: HTMLElement
  private readonly report: FinalReport
  private readonly pageLanguage: PageLanguage

  constructor(report: FinalReport, pageLanguage: PageLanguage, retry: () => void) {
    this.report = report
    this.pageLanguage = pageLanguage
    this.element = screenPanel('result.heading', pageLanguage)
    this.element.append(
      this.totalLine(),
      this.actions(retry),
      this.rowSection('result.migrated', migratedRows),
      this.rowSection('result.unmigrated', unmigratedRows),
      this.reminders(),
    )
  }

  private totalLine(): HTMLElement {
    const totalLine = document.createElement('p')
    totalLine.className = 'total-line'
    this.pageLanguage.follow(() => {
      totalLine.textContent = figuresText(this.report.figures, this.pageLanguage)
    })
    return totalLine
  }

  private actions(retry: () => void): HTMLElement {
    const downloadButton = new DownloadButton('report', this.pageLanguage, () =>
      Promise.resolve(this.report),
    )
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(
      ...(this.report.canRetry ? [mainButton('result.retry', this.pageLanguage, retry)] : []),
      downloadButton.element,
      downloadButton.failureLine,
    )
    return actions
  }

  private rowSection(headingKey: TextKey, rowsOf: typeof migratedRows): HTMLElement {
    const list = rowList([])
    const section = document.createElement('div')
    section.append(localizedElement('h3', headingKey, this.pageLanguage), list)
    this.pageLanguage.follow(() => {
      const rows = rowsOf(this.report, this.pageLanguage)
      list.ariaLabel = this.pageLanguage.text(headingKey)
      list.replaceChildren(...rows)
      section.hidden = rows.length === 0
    })
    return section
  }

  private reminders(): HTMLElement {
    const reminders = document.createElement('div')
    reminders.className = 'reminders'
    reminders.append(
      localizedElement('h3', 'result.reminders', this.pageLanguage),
      ...this.report.notes.flatMap((note) => this.reminder(note)),
    )
    return reminders
  }

  private reminder(note: ReportNote): readonly HTMLElement[] {
    const text = localizedElement('p', `note.${note}`, this.pageLanguage)
    return note === 'remove-app-access' ? [text, this.appAccessLink()] : [text]
  }

  private appAccessLink(): HTMLElement {
    const link = localizedElement('a', 'result.appAccess', this.pageLanguage)
    link.href = APP_ACCESS_URL
    link.target = '_blank'
    link.rel = 'noreferrer'
    return link
  }
}
