import type { FinalReport, ReportNote } from '../engine/final-report.ts'
import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { figuresText } from './figures-text.ts'
import { localizedElement } from './localized-element.ts'
import { resultActionArea, type ResultActions } from './result-actions.ts'
import { migratedRows, unmigratedRows } from './result-rows.ts'
import { plainOrLongList, replaceList } from './long-list.ts'
import { plainList } from './row-contents.ts'
import { screenPanel } from './screen-panel.ts'

const APP_ACCESS_URL = 'https://www.spotify.com/account/apps/'

export class ResultScreen {
  readonly element: HTMLElement
  private readonly report: FinalReport
  private readonly pageLanguage: PageLanguage

  constructor(report: FinalReport, pageLanguage: PageLanguage, resultActions: ResultActions) {
    this.report = report
    this.pageLanguage = pageLanguage
    this.element = screenPanel('result.heading', pageLanguage)
    this.element.append(
      this.totalLine(),
      resultActionArea(report, pageLanguage, resultActions),
      this.rowSection('result.migrated', migratedRows, plainList),
      this.rowSection('result.unmigrated', unmigratedRows, plainOrLongList),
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

  private rowSection(
    headingKey: TextKey,
    rowsOf: typeof migratedRows,
    listOf: typeof plainOrLongList,
  ): HTMLElement {
    const listArea = document.createElement('div')
    const section = document.createElement('div')
    section.append(localizedElement('h3', headingKey, this.pageLanguage), listArea)
    this.pageLanguage.follow(() => {
      const rowBuilders = rowsOf(this.report, this.pageLanguage)
      replaceList(listArea, listOf(this.pageLanguage.text(headingKey), rowBuilders))
      section.hidden = rowBuilders.length === 0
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
