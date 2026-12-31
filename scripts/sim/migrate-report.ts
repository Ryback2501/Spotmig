import type { CategoryResult, FailedItem } from '../../src/engine/category-result.ts'
import type { MigrationJob } from '../../src/engine/migration.ts'
import type { PlannedCategory } from '../../src/engine/migration-plan.ts'
import { entryPage } from '../../src/engine/playlist-responses.ts'
import { migratableCount } from '../../src/engine/snapshot-entries.ts'
import type { RefusedEntry } from '../../src/engine/addition-progress.ts'
import type {
  DifferingEntry,
  PlaylistVerification,
} from '../../src/engine/playlist-verification.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { PlaylistEntry } from '../../src/engine/snapshot-storage.ts'
import {
  CATEGORY_NAMES,
  type CategoryName,
  type SourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import type { FakePlaylist } from '../../src/fake/fake-account.ts'
import { CATEGORY_LABELS, entryLine, itemText, playlistLine } from './snapshot-lines.ts'

function refusedEntriesIn(verification: PlaylistVerification | null): readonly RefusedEntry[] {
  return verification === null || verification.status === 'edited-in-destination'
    ? []
    : [...verification.failedEntries].filter((entry) => entry.reason === 'rejected-by-spotify')
}

function copiedCount(
  entries: readonly PlaylistEntry[],
  verification: PlaylistVerification | null,
): number {
  return verification === null || verification.status === 'compared'
    ? migratableCount(entries) - refusedEntriesIn(verification).length
    : verification.expectedCount
}

function uncopiedText(verification: PlaylistVerification | null): string {
  if (verification?.status === 'left-edited') {
    return `, ${verification.failedEntries.length} failed`
  }
  const refusedCount = refusedEntriesIn(verification).length
  return refusedCount === 0 ? '' : `, ${refusedCount} failed`
}

function failedLine(failedItem: FailedItem | RefusedEntry): string {
  const { position, reason, item } = failedItem
  const statusText = reason === 'rejected-by-spotify' ? ` (${failedItem.status})` : ''
  return `    position ${position} ${reason}${statusText}: ${itemText(item)}`
}

function gapText(refusedEntries: readonly RefusedEntry[]): string {
  const positions = refusedEntries.map(({ position }) => position).join(', ')
  return refusedEntries.length === 1
    ? `1 gap at position ${positions}`
    : `${refusedEntries.length} gaps at positions ${positions}`
}

function processedLine(
  snapshotPlaylist: SnapshotPlaylist,
  verification: PlaylistVerification | null,
): string {
  if (snapshotPlaylist.kind !== 'to-copy') {
    return playlistLine(snapshotPlaylist)
  }
  const { playlist, entries } = snapshotPlaylist
  const skippedCount = entries.length - migratableCount(entries)
  const failedText = uncopiedText(verification)
  return `${playlist.name}: ${copiedCount(entries, verification)} entries copied, ${skippedCount} skipped${failedText}`
}

function differenceLine({ position, reason, expectedItem, foundItem }: DifferingEntry): string {
  return `    position ${position} ${reason}: expected ${itemText(expectedItem)}, found ${itemText(foundItem)}`
}

export function verificationLines(
  playlistName: string,
  verification: PlaylistVerification,
): readonly string[] {
  if (verification.status !== 'compared') {
    const { expectedCount, foundCount } = verification
    return [
      `${playlistName}: edited-in-destination (expected ${expectedCount}, found ${foundCount})`,
    ]
  }
  const { matchCount, regionalCount, failedEntries } = verification
  const refusedEntries = refusedEntriesIn(verification)
  const differingEntries = failedEntries.filter(
    (entry) => entry.reason === 'differs-in-destination',
  )
  const differenceCount = differingEntries.length
  if (regionalCount === 0 && failedEntries.length === 0) {
    return [`${playlistName}: ${matchCount} / ${matchCount} match`]
  }
  const differences = `${differenceCount} ${differenceCount === 1 ? 'difference' : 'differences'}`
  const gaps = refusedEntries.length === 0 ? '' : `, ${gapText(refusedEntries)}`
  return [
    `${playlistName}: ${matchCount} match, ${regionalCount} same track (different regional version), ${differences}${gaps}`,
    ...differingEntries.map(differenceLine),
  ]
}

function processedLines(
  snapshotPlaylist: SnapshotPlaylist,
  verification: PlaylistVerification | null,
): readonly string[] {
  const line = processedLine(snapshotPlaylist, verification)
  return verification === null
    ? [line]
    : [
        line,
        ...refusedEntriesIn(verification).map(failedLine),
        ...verificationLines(snapshotPlaylist.playlist.name, verification),
      ]
}

function savedCategoryLines(
  { name, entries }: PlannedCategory,
  result: CategoryResult,
): readonly string[] {
  if (result.status === 'unavailable') {
    return [`${CATEGORY_LABELS[name]}: unavailable`]
  }
  const { savedCount, failedItems } = result
  const skippedCount = entries.length - migratableCount(entries)
  return [
    `${CATEGORY_LABELS[name]}: ${savedCount} saved, ${skippedCount} skipped, ${failedItems.length} failed`,
    ...failedItems.map(failedLine),
  ]
}

export function jobLines(
  { playlists, categories }: MigrationJob,
  verificationByProcessedId: ReadonlyMap<string, PlaylistVerification | null>,
  resultByProcessedCategory: ReadonlyMap<CategoryName, CategoryResult>,
): readonly string[] {
  const playlistById = new Map(playlists.map((playlist) => [playlist.playlist.id, playlist]))
  const playlistLines = [...verificationByProcessedId].flatMap(([id, verification]) => {
    const snapshotPlaylist = playlistById.get(id)
    return snapshotPlaylist === undefined ? [] : processedLines(snapshotPlaylist, verification)
  })
  const categoryLines = categories.flatMap((category) => {
    const result = resultByProcessedCategory.get(category.name)
    return result === undefined ? [] : savedCategoryLines(category, result)
  })
  return [...playlistLines, ...categoryLines]
}

export function libraryLines(
  { categories }: SourceSnapshot,
  savedUris: readonly string[],
): readonly string[] {
  return CATEGORY_NAMES.map((name) => {
    const savedEntries = categories[name].entries.filter(
      ({ item }) => item !== null && savedUris.includes(item.uri),
    )
    return `${CATEGORY_LABELS[name]}: ${savedEntries.length}`
  })
}

export function destinationLines(
  playlists: readonly FakePlaylist[],
  playlistName: string,
): readonly string[] {
  const namedPlaylists = playlists.filter(({ name }) => name === playlistName)
  if (namedPlaylists.length === 0) {
    throw new Error(`DESTINATION has no playlist called "${playlistName}"`)
  }
  return namedPlaylists.flatMap(({ name, entries }) => [
    `${name}: ${entries.length} entries`,
    ...entryPage({ items: entries, next: null }, 0).values.map(entryLine),
  ])
}
