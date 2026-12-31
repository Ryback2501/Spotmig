import type { SnapshotPart } from '../engine/progress-update.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { cover } from './cover.ts'
import { localizedElement } from './localized-element.ts'

function partTitle(part: SnapshotPart, pageLanguage: PageLanguage): HTMLElement {
  if (part.kind === 'category') {
    return localizedElement('div', `category.${part.name}`, pageLanguage)
  }
  const title = document.createElement('div')
  title.textContent = part.playlist.name
  title.dir = 'auto'
  return title
}

export function snapshotRow(part: SnapshotPart, pageLanguage: PageLanguage): HTMLLIElement {
  const title = partTitle(part, pageLanguage)
  title.className = 'row-title'
  const kind = localizedElement('div', `row.${part.kind}`, pageLanguage)
  kind.className = 'row-kind'
  const texts = document.createElement('div')
  texts.append(title, kind)
  const row = document.createElement('li')
  row.className = 'row'
  row.append(cover(part.kind === 'playlist' ? part.playlist.coverUrl : null), texts)
  return row
}
