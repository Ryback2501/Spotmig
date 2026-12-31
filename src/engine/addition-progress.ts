import { halfSizes } from './batches.ts'
import { ADDED_ENTRIES_LIMIT } from './destination-requests.ts'
import { isSameItem } from './regional-version.ts'
import type { MigratableEntry } from './snapshot-entries.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

export interface RefusedEntry extends MigratableEntry<PlaylistItem> {
  readonly reason: 'rejected-by-spotify'
  readonly status: number
}

export interface AdditionProgress {
  readonly confirmedCount: number
  readonly pendingUris: readonly string[]
  readonly splitSizes: readonly number[]
  readonly refusedEntries: readonly RefusedEntry[]
  readonly pendingPosition: number | null
}

export interface CopyEdit {
  readonly expectedCount: number
  readonly foundCount: number
}

export interface CopyContent {
  readonly totalCount: number
  readonly laterItems: readonly (PlaylistItem | null)[]
}

export const NOTHING_ADDED: AdditionProgress = {
  confirmedCount: 0,
  pendingUris: [],
  splitSizes: [],
  refusedEntries: [],
  pendingPosition: null,
}

export function isEdit(progress: AdditionProgress | CopyEdit): progress is CopyEdit {
  return 'foundCount' in progress
}

export function acceptedEntries<Entry extends { readonly position: number }>(
  entries: readonly Entry[],
  refusedEntries: readonly RefusedEntry[],
): readonly Entry[] {
  const refusedPositions = new Set(refusedEntries.map(({ position }) => position))
  return entries.filter(({ position }) => !refusedPositions.has(position))
}

export function withPendingBatch(
  progress: AdditionProgress,
  entries: readonly MigratableEntry<PlaylistItem>[],
): AdditionProgress {
  if (progress.pendingUris.length > 0) {
    return progress
  }
  const { confirmedCount, splitSizes, refusedEntries } = progress
  const [batchSize = ADDED_ENTRIES_LIMIT, ...laterSizes] = splitSizes
  const pendingEntries = acceptedEntries(entries, refusedEntries).slice(
    confirmedCount,
    confirmedCount + batchSize,
  )
  return {
    ...progress,
    pendingUris: pendingEntries.map(({ item }) => item.uri),
    splitSizes: laterSizes,
  }
}

export function withoutRefusedBatch(
  progress: AdditionProgress,
  entries: readonly MigratableEntry<PlaylistItem>[],
  status: number,
): AdditionProgress {
  const { confirmedCount, pendingUris, splitSizes, refusedEntries } = progress
  if (pendingUris.length > 1) {
    const [firstSize, secondSize] = halfSizes(pendingUris.length)
    return {
      ...progress,
      pendingUris: pendingUris.slice(0, firstSize),
      splitSizes: [secondSize, ...splitSizes],
    }
  }
  const newRefusedEntries = acceptedEntries(entries, refusedEntries)
    .slice(confirmedCount, confirmedCount + 1)
    .map((entry): RefusedEntry => ({ ...entry, reason: 'rejected-by-spotify', status }))
  return {
    ...progress,
    pendingUris: [],
    refusedEntries: [...refusedEntries, ...newRefusedEntries],
  }
}

export function progressFrom(
  progress: AdditionProgress,
  { totalCount, laterItems }: CopyContent,
  entries: readonly MigratableEntry<PlaylistItem>[],
): AdditionProgress | CopyEdit {
  const { confirmedCount, pendingUris, refusedEntries } = progress
  const appliedCount = totalCount - confirmedCount
  const isAllOrNothing = appliedCount === 0 || appliedCount === pendingUris.length
  const isPart = appliedCount > 0 && appliedCount < pendingUris.length
  const appliedEntries = acceptedEntries(entries, refusedEntries).slice(confirmedCount, totalCount)
  const isStartOfBatch =
    isPart && appliedEntries.every(({ item }, index) => isSameItem(item, laterItems[index] ?? null))
  return isAllOrNothing || isStartOfBatch
    ? { ...progress, confirmedCount: totalCount, pendingUris: pendingUris.slice(appliedCount) }
    : { expectedCount: confirmedCount, foundCount: totalCount }
}
