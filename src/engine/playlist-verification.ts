import { isRegionalVersion } from './regional-version.ts'
import { type MigratableEntry, migratableEntries } from './snapshot-entries.ts'
import type { PlaylistEntry, PlaylistItem } from './snapshot-storage.ts'

export interface FailedEntry {
  readonly position: number
  readonly reason: 'differs-in-destination'
  readonly expectedItem: PlaylistItem
  readonly foundItem: PlaylistItem | null
}

export interface UncopiedEntry {
  readonly position: number
  readonly reason: 'edited-in-destination'
  readonly item: PlaylistItem
}

export type PlaylistVerification =
  | {
      readonly status: 'compared'
      readonly matchCount: number
      readonly regionalCount: number
      readonly failedEntries: readonly FailedEntry[]
    }
  | {
      readonly status: 'edited-in-destination'
      readonly expectedCount: number
      readonly foundCount: number
    }
  | {
      readonly status: 'left-edited'
      readonly expectedCount: number
      readonly foundCount: number
      readonly failedEntries: readonly UncopiedEntry[]
    }

type EntryComparison = 'match' | 'regional' | FailedEntry

function entryComparison(
  { position, item }: MigratableEntry<PlaylistItem>,
  foundItem: PlaylistItem | null,
): EntryComparison {
  if (foundItem?.uri === item.uri) {
    return 'match'
  }
  return foundItem !== null && isRegionalVersion(item, foundItem)
    ? 'regional'
    : { position, reason: 'differs-in-destination', expectedItem: item, foundItem }
}

export function playlistVerification(
  entries: readonly PlaylistEntry[],
  foundEntries: readonly PlaylistEntry[],
): PlaylistVerification {
  const expectedEntries = migratableEntries(entries)
  const expectedCount = expectedEntries.length
  const foundCount = foundEntries.length
  if (foundCount !== expectedCount) {
    return { status: 'edited-in-destination', expectedCount, foundCount }
  }
  const comparisons = expectedEntries.map((entry, index) =>
    entryComparison(entry, foundEntries[index]?.item ?? null),
  )
  return {
    status: 'compared',
    matchCount: comparisons.filter((comparison) => comparison === 'match').length,
    regionalCount: comparisons.filter((comparison) => comparison === 'regional').length,
    failedEntries: comparisons.filter((comparison) => typeof comparison !== 'string'),
  }
}
