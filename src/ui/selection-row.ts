import type { PageLanguage } from '../i18n/page-language.ts'
import { cover } from './cover.ts'
import { rowTexts } from './row-contents.ts'

interface SelectionRowContents {
  readonly title: HTMLElement
  readonly coverUrl: string | null
  readonly isSelectable: boolean
  readonly open: (() => void) | null
  details(): readonly string[]
}

export class SelectionRow {
  readonly element = document.createElement('li')
  readonly checkbox = document.createElement('input')
  private readonly detailLine = document.createElement('div')
  private readonly openButton = document.createElement('button')
  private readonly contents: SelectionRowContents
  private readonly pageLanguage: PageLanguage

  constructor(contents: SelectionRowContents, pageLanguage: PageLanguage) {
    this.contents = contents
    this.pageLanguage = pageLanguage
    this.checkbox.type = 'checkbox'
    this.checkbox.checked = contents.isSelectable
    this.checkbox.disabled = !contents.isSelectable
    const label = document.createElement('label')
    label.className = 'row selectable-row'
    label.append(this.checkbox, cover(contents.coverUrl), rowTexts(contents.title, this.detailLine))
    const line = document.createElement('div')
    line.className = 'selection-line'
    line.append(label)
    if (contents.open !== null) {
      this.openButton.type = 'button'
      this.openButton.className = 'open-button'
      this.openButton.addEventListener('click', contents.open)
      line.append(this.openButton)
    }
    this.element.append(line)
  }

  showDetails(): void {
    this.openButton.ariaLabel = this.pageLanguage.text('entries.open', {
      name: this.contents.title.textContent,
    })
    const detailParts = this.contents.details().map((detail) => {
      const part = document.createElement('span')
      part.className = 'row-detail-part'
      part.textContent = detail
      return part
    })
    this.detailLine.replaceChildren(
      ...detailParts.flatMap((part, index) => (index === 0 ? [part] : [' · ', part])),
    )
  }
}
