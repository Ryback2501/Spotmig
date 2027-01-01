import type {
  FinalReport,
  ReportedCategory,
  ReportedPlaylist,
  UnmigratedItem,
} from '../engine/final-report.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { figuresText } from './figures-text.ts'
import type { RowBuilder } from './long-list.ts'
import { textRow } from './row-contents.ts'
import { unmigratedItemRow, unmigratedPlaylistRow } from './unmigrated-rows.ts'
import { verificationText } from './verification-text.ts'

function playlistDetails(
  playlist: ReportedPlaylist,
  pageLanguage: PageLanguage,
): readonly string[] {
  if (playlist.status === 'skipped') {
    return [pageLanguage.text('jobStep.skipped')]
  }
  const { figures, verification, unmigratedItems } = playlist
  return [
    figuresText(figures, pageLanguage),
    ...(verification === null
      ? []
      : [verificationText(verification, unmigratedItems, pageLanguage)]),
  ]
}

function categoryDetail(category: ReportedCategory, pageLanguage: PageLanguage): string {
  return category.status === 'unavailable'
    ? pageLanguage.text('review.unavailable')
    : figuresText(category.figures, pageLanguage)
}

export function migratedRows(
  { playlists, categories }: FinalReport,
  pageLanguage: PageLanguage,
): readonly RowBuilder[] {
  return [
    ...playlists.map(
      (playlist) => () => textRow(playlist.name, playlistDetails(playlist, pageLanguage)),
    ),
    ...categories.map(
      (category) => () =>
        textRow(pageLanguage.text(`category.${category.name}`), [
          categoryDetail(category, pageLanguage),
        ]),
    ),
  ]
}

export function unmigratedRows(
  { playlists, categories }: FinalReport,
  pageLanguage: PageLanguage,
): readonly RowBuilder[] {
  const itemRows = (place: string, items: readonly UnmigratedItem[]): readonly RowBuilder[] =>
    items.map((item) => () => unmigratedItemRow(place, item, pageLanguage))
  return [
    ...playlists.flatMap((playlist) =>
      playlist.status === 'skipped'
        ? [() => unmigratedPlaylistRow(playlist.name, playlist.reason, pageLanguage)]
        : itemRows(playlist.name, playlist.unmigratedItems),
    ),
    ...categories.flatMap((category) => {
      const categoryName = pageLanguage.text(`category.${category.name}`)
      return category.status === 'unavailable'
        ? [() => textRow(categoryName, [pageLanguage.text('review.unavailable')])]
        : itemRows(categoryName, category.unmigratedItems)
    }),
  ]
}
