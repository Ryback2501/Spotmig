import {
  acceptedEntries,
  type AdditionProgress,
  type CopyContent,
  type CopyEdit,
  type RefusedEntry,
} from './addition-progress.ts'
import { isSameItem } from './regional-version.ts'
import type { MigratableEntry } from './snapshot-entries.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

export interface Insertion {
  readonly refusedEntry: RefusedEntry
  readonly index: number
}

export function insertionOf(
  refusedEntry: RefusedEntry,
  { refusedEntries }: AdditionProgress,
  entries: readonly MigratableEntry<PlaylistItem>[],
): Insertion {
  const earlierEntries = acceptedEntries(entries, refusedEntries).filter(
    ({ position }) => position < refusedEntry.position,
  )
  return { refusedEntry, index: earlierEntries.length }
}

export function progressAfterInsertion(
  progress: AdditionProgress,
  { refusedEntry }: Insertion,
): AdditionProgress {
  return {
    ...progress,
    confirmedCount: progress.confirmedCount + 1,
    refusedEntries: progress.refusedEntries.filter(
      ({ position }) => position !== refusedEntry.position,
    ),
    pendingPosition: null,
  }
}

export function progressAfterRefusal(
  progress: AdditionProgress,
  { refusedEntry }: Insertion,
  status: number,
): AdditionProgress {
  return {
    ...progress,
    refusedEntries: progress.refusedEntries.map((entry) =>
      entry.position === refusedEntry.position ? { ...entry, status } : entry,
    ),
    pendingPosition: null,
  }
}

export function progressFromContent(
  progress: AdditionProgress,
  insertion: Insertion,
  { totalCount, laterItems }: CopyContent,
): AdditionProgress | CopyEdit {
  const { confirmedCount, pendingPosition } = progress
  if (totalCount === confirmedCount) {
    return { ...progress, pendingPosition: null }
  }
  const isInserted =
    pendingPosition !== null &&
    totalCount === confirmedCount + 1 &&
    isSameItem(insertion.refusedEntry.item, laterItems[0] ?? null)
  return isInserted
    ? progressAfterInsertion(progress, insertion)
    : { expectedCount: confirmedCount, foundCount: totalCount }
}
