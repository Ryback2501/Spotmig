import type { CategoryEntry, PlaylistEntry, PlaylistItem } from './snapshot-storage.ts'

export type SnapshotEntry = PlaylistEntry | CategoryEntry

export interface MigratableEntry {
  readonly position: number
  readonly item: PlaylistItem
}

export function migratableEntries(entries: readonly PlaylistEntry[]): readonly MigratableEntry[] {
  return entries.flatMap(({ position, item, skipReason }) =>
    item === null || skipReason !== null ? [] : [{ position, item }],
  )
}

export function migratableCount(entries: readonly SnapshotEntry[]): number {
  return entries.filter(({ skipReason }) => skipReason === null).length
}
