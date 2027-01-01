import {
  categoryRequestEstimate,
  playlistRequestEstimate,
  type RequestEstimate,
  totalRequestEstimate,
} from './request-estimate.ts'
import type { Selection } from './selection.ts'
import { migratableCount, type SnapshotEntry } from './snapshot-entries.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'
import type { EntrySkipReason } from './snapshot-storage.ts'
import {
  CATEGORY_NAMES,
  type CategoryName,
  type SnapshotCategory,
  type SourceSnapshot,
} from './source-snapshot.ts'

export interface PlannedCategory extends SnapshotCategory {
  readonly name: CategoryName
}

type EntryContainer =
  | { readonly kind: 'playlist'; readonly name: string }
  | { readonly kind: 'category'; readonly name: CategoryName }

export interface SkippedEntry {
  readonly container: EntryContainer
  readonly position: number
  readonly itemName: string | null
  readonly reason: EntrySkipReason
}

export interface MigrationPlan {
  readonly playlists: readonly SnapshotPlaylist[]
  readonly categories: readonly PlannedCategory[]
  readonly itemCount: number
  readonly playlistEntryCount: number
  readonly skippedEntries: readonly SkippedEntry[]
  readonly requestEstimate: RequestEstimate
  readonly suggestedPlaylist: PlaylistToCopy | null
}

function skippedEntriesIn(
  container: EntryContainer,
  entries: readonly SnapshotEntry[],
): readonly SkippedEntry[] {
  return entries.flatMap(({ position, item, skipReason }) =>
    skipReason === null
      ? []
      : [{ container, position, itemName: item?.name ?? null, reason: skipReason }],
  )
}

function suggestedPlaylist(playlistsToCopy: readonly PlaylistToCopy[]): PlaylistToCopy | null {
  const [shortestPlaylist = null] = playlistsToCopy
    .filter(({ entries }) => migratableCount(entries) > 0)
    .toSorted((first, second) => first.entries.length - second.entries.length)
  return shortestPlaylist
}

function selectedCategories(
  { categories }: SourceSnapshot,
  { categoryNames }: Selection,
): readonly PlannedCategory[] {
  return CATEGORY_NAMES.filter((name) => categoryNames.has(name)).map((name) => ({
    name,
    ...categories[name],
  }))
}

function skippedEntries(
  playlistsToCopy: readonly PlaylistToCopy[],
  categories: readonly PlannedCategory[],
): readonly SkippedEntry[] {
  return [
    ...playlistsToCopy.flatMap(({ playlist, entries }) =>
      skippedEntriesIn({ kind: 'playlist', name: playlist.name }, entries),
    ),
    ...categories.flatMap(({ name, entries }) =>
      skippedEntriesIn({ kind: 'category', name }, entries),
    ),
  ]
}

export function migrationPlan(snapshot: SourceSnapshot, selection: Selection): MigrationPlan {
  const playlists = snapshot.playlists.filter(({ playlist }) =>
    selection.playlistIds.has(playlist.id),
  )
  const playlistsToCopy = playlists.filter((playlist) => playlist.kind === 'to-copy')
  const categories = selectedCategories(snapshot, selection)
  const playlistEntryCount = playlistsToCopy.flatMap(({ entries }) => entries).length
  return {
    playlists,
    categories,
    itemCount: playlistEntryCount + categories.flatMap(({ entries }) => entries).length,
    playlistEntryCount,
    skippedEntries: skippedEntries(playlistsToCopy, categories),
    requestEstimate: totalRequestEstimate([
      ...playlistsToCopy.map(({ entries }) => playlistRequestEstimate(entries)),
      ...categories.map(({ name, entries }) => categoryRequestEstimate(name, entries)),
    ]),
    suggestedPlaylist: suggestedPlaylist(playlistsToCopy),
  }
}

export function isEmptyPlan({ requestEstimate }: MigrationPlan): boolean {
  return requestEstimate.fast === 0
}
