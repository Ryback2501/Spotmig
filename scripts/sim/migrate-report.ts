import type { CategoryResult } from '../../src/engine/category-result.ts'
import type { MigrationJob } from '../../src/engine/migration.ts'
import type { PlannedCategory } from '../../src/engine/migration-plan.ts'
import { entryPage } from '../../src/engine/playlist-responses.ts'
import { migratableCount } from '../../src/engine/snapshot-entries.ts'
import type { FailedEntry, PlaylistVerification } from '../../src/engine/playlist-verification.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { PlaylistEntry } from '../../src/engine/snapshot-storage.ts'
import {
  CATEGORY_NAMES,
  type CategoryName,
  type SourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import type { FakePlaylist } from '../../src/fake/fake-account.ts'
import { CATEGORY_LABELS, entryLine, itemText, playlistLine } from './snapshot-lines.ts'

function copiedCount(
  entries: readonly PlaylistEntry[],
  verification: PlaylistVerification | null,
): number {
  return verification === null || verification.status === 'compared'
    ? migratableCount(entries)
    : verification.expectedCount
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
  const failedText =
    verification?.status === 'left-edited' ? `, ${verification.failedEntries.length} failed` : ''
  return `${playlist.name}: ${copiedCount(entries, verification)} entries copied, ${skippedCount} skipped${failedText}`
}

function differenceLine({ position, reason, expectedItem, foundItem }: FailedEntry): string {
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
  const differenceCount = failedEntries.length
  if (regionalCount === 0 && differenceCount === 0) {
    return [`${playlistName}: ${matchCount} / ${matchCount} match`]
  }
  const differences = `${differenceCount} ${differenceCount === 1 ? 'difference' : 'differences'}`
  return [
    `${playlistName}: ${matchCount} match, ${regionalCount} same track (different regional version), ${differences}`,
    ...failedEntries.map(differenceLine),
  ]
}

function processedLines(
  snapshotPlaylist: SnapshotPlaylist,
  verification: PlaylistVerification | null,
): readonly string[] {
  const line = processedLine(snapshotPlaylist, verification)
  return verification === null
    ? [line]
    : [line, ...verificationLines(snapshotPlaylist.playlist.name, verification)]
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
    ...failedItems.map(
      ({ position, reason, item }) => `    position ${position} ${reason}: ${itemText(item)}`,
    ),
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
