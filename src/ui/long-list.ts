import { plainList } from './row-contents.ts'
import { rowRange } from './row-range.ts'

const PLAIN_LIST_ROW_COUNT = 50

export type RowBuilder = () => HTMLLIElement

export class LongList {
  readonly element = document.createElement('div')
  private readonly rowBuilders: readonly RowBuilder[]
  private readonly list = document.createElement('ul')
  private readonly shownRowByIndex = new Map<number, HTMLLIElement>()
  private rowHeight = 0
  private firstRowOffset = 0

  constructor(name: string, rowBuilders: readonly RowBuilder[]) {
    this.rowBuilders = rowBuilders
    this.list.role = 'list'
    this.element.className = 'long-list'
    this.element.role = 'group'
    this.element.ariaLabel = name
    this.element.tabIndex = 0
    this.element.style.setProperty('--row-count', String(rowBuilders.length))
    this.element.append(this.list)
    this.element.addEventListener('scroll', () => {
      this.fitRows()
    })
    this.element.addEventListener('keydown', (event) => {
      this.scrollToEdge(event)
    })
    new ResizeObserver(() => {
      this.fitRows()
    }).observe(this.element)
  }

  private scrollToEdge(event: KeyboardEvent): void {
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      this.fitRows()
      this.element.scrollTop = event.key === 'Home' ? 0 : this.element.scrollHeight
    }
  }

  private fitRows(): void {
    if (this.element.clientHeight === 0) {
      return
    }
    const [firstShownRow] = this.shownRowByIndex.values()
    const measuredRow = firstShownRow ?? this.addRow(0, null)
    const rowHeight = measuredRow.getBoundingClientRect().height
    if (rowHeight !== this.rowHeight) {
      const isFirstMeasure = this.rowHeight === 0
      this.rowHeight = rowHeight
      if (!isFirstMeasure) {
        this.element.scrollTop = this.firstRowOffset * rowHeight
      }
    }
    this.firstRowOffset = this.element.scrollTop / rowHeight
    this.showNearbyRows()
  }

  private showNearbyRows(): void {
    const { start, end } = rowRange({
      scrollTop: this.element.scrollTop,
      visibleHeight: this.element.clientHeight,
      rowHeight: this.rowHeight,
      rowCount: this.rowBuilders.length,
    })
    for (const [index, row] of this.shownRowByIndex) {
      if (index < start || index >= end) {
        row.remove()
        this.shownRowByIndex.delete(index)
      }
    }
    let nextRow: HTMLLIElement | null = null
    for (let index = end - 1; index >= start; index -= 1) {
      nextRow = this.shownRowByIndex.get(index) ?? this.addRow(index, nextRow)
    }
  }

  private addRow(index: number, nextRow: HTMLLIElement | null): HTMLLIElement {
    const rowBuilder = this.rowBuilders[index]
    if (rowBuilder === undefined) {
      throw new Error(`the list has no row ${index}`)
    }
    const row = rowBuilder()
    row.ariaPosInSet = String(index + 1)
    row.ariaSetSize = String(this.rowBuilders.length)
    row.style.setProperty('--row-index', String(index))
    this.list.insertBefore(row, nextRow)
    this.shownRowByIndex.set(index, row)
    return row
  }
}

export function replaceList(listArea: HTMLElement, list: HTMLElement): void {
  const scrollTop = listArea.firstElementChild?.scrollTop ?? 0
  listArea.replaceChildren(list)
  list.scrollTop = scrollTop
}

export function plainOrLongList(name: string, rowBuilders: readonly RowBuilder[]): HTMLElement {
  return rowBuilders.length > PLAIN_LIST_ROW_COUNT
    ? new LongList(name, rowBuilders).element
    : plainList(name, rowBuilders)
}
