import type { SnapshotEntry } from '../engine/snapshot-entries.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { cover } from './cover.ts'
import { rowTexts, spotifyName } from './row-contents.ts'

function entryDetail({ item, skipReason }: SnapshotEntry, pageLanguage: PageLanguage): HTMLElement {
  const artistNames = item?.artists.join(', ') ?? ''
  const detail = spotifyName(artistNames)
  if (skipReason !== null) {
    const reason = document.createElement('span')
    reason.className = 'is-warning'
    reason.textContent = pageLanguage.text(`shortReason.${skipReason}`)
    detail.prepend(reason, ...(artistNames === '' ? [] : [' · ']))
  }
  return detail
}

export function entryRow(entry: SnapshotEntry, pageLanguage: PageLanguage): HTMLLIElement {
  const { item, position } = entry
  const positionLabel = document.createElement('div')
  positionLabel.className = 'entry-position'
  positionLabel.textContent = pageLanguage.numberText(position + 1)
  const title = spotifyName(item?.name ?? pageLanguage.text('unmigrated.unnamed'))
  const row = document.createElement('li')
  row.className = 'row entry-row'
  row.append(
    positionLabel,
    cover(item?.coverUrl ?? null),
    rowTexts(title, entryDetail(entry, pageLanguage)),
  )
  return row
}
