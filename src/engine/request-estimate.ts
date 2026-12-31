import { ADDED_ENTRIES_LIMIT, SAVED_ITEMS_LIMIT } from './destination-requests.ts'
import { CHECKED_CATEGORY_NAMES } from './library-check.ts'
import { migratableCount, type SnapshotEntry } from './snapshot-entries.ts'
import type { CategoryName } from './source-snapshot.ts'

export interface RequestEstimate {
  readonly fast: number
  readonly exactOrder: number
}

export function playlistRequestEstimate(entries: readonly SnapshotEntry[]): RequestEstimate {
  const creationCount = 1
  const addCount = Math.ceil(migratableCount(entries) / ADDED_ENTRIES_LIMIT)
  const verificationReadCount = addCount
  const requestCount = creationCount + addCount + verificationReadCount
  return { fast: requestCount, exactOrder: requestCount }
}

export function categoryRequestEstimate(
  name: CategoryName,
  entries: readonly SnapshotEntry[],
): RequestEstimate {
  const migratableItemCount = migratableCount(entries)
  const saveCount = Math.ceil(migratableItemCount / SAVED_ITEMS_LIMIT)
  if (name === 'likedSongs') {
    return { fast: saveCount, exactOrder: migratableItemCount }
  }
  const checkCount = CHECKED_CATEGORY_NAMES.has(name) ? saveCount : 0
  const requestCount = saveCount + checkCount
  return { fast: requestCount, exactOrder: requestCount }
}

export function totalRequestEstimate(estimates: readonly RequestEstimate[]): RequestEstimate {
  return {
    fast: estimates.reduce((total, { fast }) => total + fast, 0),
    exactOrder: estimates.reduce((total, { exactOrder }) => total + exactOrder, 0),
  }
}
