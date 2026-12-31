import type { CategoryEntry, LibraryItem, PlaylistEntry, PlaylistItem } from './snapshot-storage.ts'

export type SnapshotEntry = PlaylistEntry | CategoryEntry

export interface MigratableEntry<Item extends PlaylistItem | LibraryItem> {
  readonly position: number
  readonly item: Item
}

interface EntryWithItem<Item> {
  readonly position: number
  readonly item: Item | null
  readonly skipReason: SnapshotEntry['skipReason']
}

export function migratableEntries<Item extends PlaylistItem | LibraryItem>(
  entries: readonly EntryWithItem<Item>[],
): readonly MigratableEntry<Item>[] {
  return entries.flatMap(({ position, item, skipReason }) =>
    item === null || skipReason !== null ? [] : [{ position, item }],
  )
}

export function inSourceOrder<Entry extends { readonly position: number }>(
  entries: readonly Entry[],
): readonly Entry[] {
  return entries.toSorted((one, other) => one.position - other.position)
}

export function migratableCount(entries: readonly SnapshotEntry[]): number {
  return entries.filter(({ skipReason }) => skipReason === null).length
}
