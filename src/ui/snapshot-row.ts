import type { SnapshotPart } from '../engine/progress-update.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'
import { coveredRow, rowTexts, spotifyName } from './row-contents.ts'

export function snapshotRow(part: SnapshotPart, pageLanguage: PageLanguage): HTMLLIElement {
  const title =
    part.kind === 'category'
      ? localizedElement('div', `category.${part.name}`, pageLanguage)
      : spotifyName(part.playlist.name)
  const detail = localizedElement('div', `row.${part.kind}`, pageLanguage)
  return coveredRow(
    part.kind === 'playlist' ? part.playlist.coverUrl : null,
    rowTexts(title, detail),
  )
}
