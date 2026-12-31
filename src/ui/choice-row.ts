import { cover } from './cover.ts'
import { rowTexts } from './row-contents.ts'

export interface ChoiceContents {
  readonly title: HTMLElement
  readonly coverUrl: string | null
  details(): readonly string[]
}

export class ChoiceRow {
  readonly element = document.createElement('li')
  readonly checkbox = document.createElement('input')
  private readonly detailLine = document.createElement('div')
  private readonly contents: ChoiceContents

  constructor(contents: ChoiceContents) {
    this.contents = contents
    this.checkbox.type = 'checkbox'
    this.checkbox.checked = true
    const label = document.createElement('label')
    label.className = 'row choice'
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

  makeUnavailable(): void {
    this.checkbox.checked = false
    this.checkbox.disabled = true
  }
}
