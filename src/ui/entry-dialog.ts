import type { SnapshotEntry } from '../engine/snapshot-entries.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { textButton } from './buttons.ts'
import { entryRow } from './entry-row.ts'
import { LongList } from './long-list.ts'

const HEADING_ID = 'entry-dialog-heading'

export class EntryDialog {
  readonly element = document.createElement('dialog')
  private readonly pageLanguage: PageLanguage
  private readonly heading = document.createElement('h3')
  private readonly listArea = document.createElement('div')

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    this.heading.id = HEADING_ID
    this.heading.dir = 'auto'
    const closeButton = textButton('entries.close', pageLanguage, () => {
      this.element.close()
    })
    const header = document.createElement('div')
    header.className = 'entry-dialog-header'
    header.append(this.heading, closeButton)
    this.listArea.className = 'entry-dialog-list'
    this.element.className = 'entry-dialog'
    this.element.setAttribute('aria-labelledby', HEADING_ID)
    this.element.append(header, this.listArea)
    this.element.addEventListener('close', () => {
      this.listArea.replaceChildren()
    })
  }

  show(name: string, entries: readonly SnapshotEntry[]): void {
    const { pageLanguage } = this
    const longList = new LongList(
      name,
      entries.map((entry) => () => entryRow(entry, pageLanguage)),
    )
    const longestPosition = pageLanguage.numberText(entries.length)
    longList.element.style.setProperty('--position-width', `${longestPosition.length}ch`)
    longList.element.autofocus = true
    this.heading.textContent = name
    this.listArea.replaceChildren(longList.element)
    this.element.showModal()
  }
}
