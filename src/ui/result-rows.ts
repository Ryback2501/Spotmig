import type {
  FinalReport,
  ReportedCategory,
  ReportedPlaylist,
  ReportedVerification,
  UnmigratedItem,
} from '../engine/final-report.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { figuresText } from './figures-text.ts'
import { textRow } from './row-contents.ts'
import { unmigratedItemRow, unmigratedPlaylistRow } from './unmigrated-rows.ts'

function verificationText(
  { matchCount, regionalCount }: ReportedVerification,
  unmigratedItems: readonly UnmigratedItem[],
  pageLanguage: PageLanguage,
): string {
  const differingCount = unmigratedItems.filter(
    ({ reason }) => reason === 'differs-in-destination',
  ).length
  if (regionalCount + differingCount === 0) {
    return pageLanguage.text('verification.complete')
  }
  const counts = [
    pageLanguage.countText('count.matching', matchCount),
    ...(regionalCount > 0 ? [pageLanguage.countText('count.regional', regionalCount)] : []),
    ...(differingCount > 0 ? [pageLanguage.countText('count.differing', differingCount)] : []),
  ]
  return pageLanguage.text('verification.counts', { counts: counts.join(', ') })
}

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
): readonly HTMLLIElement[] {
  return [
    ...playlists.map((playlist) => textRow(playlist.name, playlistDetails(playlist, pageLanguage))),
    ...categories.map((category) =>
      textRow(pageLanguage.text(`category.${category.name}`), [
        categoryDetail(category, pageLanguage),
      ]),
    ),
  ]
}

export function unmigratedRows(
  { playlists, categories }: FinalReport,
  pageLanguage: PageLanguage,
): readonly HTMLLIElement[] {
  const itemRows = (place: string, items: readonly UnmigratedItem[]): readonly HTMLLIElement[] =>
    items.map((item) => unmigratedItemRow(place, item, pageLanguage))
  return [
    ...playlists.flatMap((playlist) =>
      playlist.status === 'skipped'
        ? [unmigratedPlaylistRow(playlist.name, playlist.reason, pageLanguage)]
        : itemRows(playlist.name, playlist.unmigratedItems),
    ),
    ...categories.flatMap((category) =>
      category.status === 'unavailable'
        ? []
        : itemRows(pageLanguage.text(`category.${category.name}`), category.unmigratedItems),
    ),
  ]
}
