import type { CategoryEntry, PlaylistEntry } from './snapshot-storage.ts'

export type SnapshotEntry = PlaylistEntry | CategoryEntry

export function migratableCount(entries: readonly SnapshotEntry[]): number {
  return entries.filter(({ skipReason }) => skipReason === null).length
}
