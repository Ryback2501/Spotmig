import { cover } from './cover.ts'
import { rowTexts } from './row-contents.ts'

interface SelectionRowContents {
  readonly title: HTMLElement
  readonly coverUrl: string | null
  readonly isSelectable: boolean
  details(): readonly string[]
}

export class SelectionRow {
  readonly element = document.createElement('li')
  readonly checkbox = document.createElement('input')
  private readonly detailLine = document.createElement('div')
  private readonly contents: SelectionRowContents

  constructor(contents: SelectionRowContents) {
    this.contents = contents
    this.checkbox.type = 'checkbox'
    this.checkbox.checked = contents.isSelectable
    this.checkbox.disabled = !contents.isSelectable
    const label = document.createElement('label')
    label.className = 'row selectable-row'
    label.append(this.checkbox, cover(contents.coverUrl), rowTexts(contents.title, this.detailLine))
    this.element.append(label)
  }

  showDetails(): void {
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
