import { cover } from './cover.ts'

export function spotifyName(name: string): HTMLElement {
  const element = document.createElement('div')
  element.textContent = name
  element.dir = 'auto'
  return element
}

export function rowTexts(title: HTMLElement, detail: HTMLElement): HTMLElement {
  title.className = 'row-title'
  detail.className = 'row-detail'
  const texts = document.createElement('div')
  texts.append(title, detail)
  return texts
}

export function coveredRow(coverUrl: string | null, texts: HTMLElement): HTMLLIElement {
  const row = document.createElement('li')
  row.className = 'row'
  row.append(cover(coverUrl), texts)
  return row
}

export function rowList(rows: readonly HTMLElement[]): HTMLUListElement {
  const list = document.createElement('ul')
  list.className = 'row-list'
  list.role = 'list'
  list.append(...rows)
  return list
}
