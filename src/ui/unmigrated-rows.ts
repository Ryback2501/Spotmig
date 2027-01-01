import type { UnmigratedItem } from '../engine/final-report.ts'
import type { PlaylistSkipReason } from '../engine/snapshot-storage.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { textRow } from './row-contents.ts'

export function unmigratedItemRow(
  place: string,
  { position, itemName, reason }: UnmigratedItem,
  pageLanguage: PageLanguage,
): HTMLLIElement {
  return textRow(itemName ?? pageLanguage.text('unmigrated.unnamed'), [
    pageLanguage.text('unmigrated.place', {
      place,
      position: pageLanguage.numberText(position + 1),
    }),
    pageLanguage.text(`reason.${reason}`),
  ])
}

export function unmigratedPlaylistRow(
  name: string,
  reason: PlaylistSkipReason,
  pageLanguage: PageLanguage,
): HTMLLIElement {
  return textRow(name, [
    pageLanguage.text('unmigrated.playlist'),
    pageLanguage.text(`reason.${reason}`),
  ])
}
