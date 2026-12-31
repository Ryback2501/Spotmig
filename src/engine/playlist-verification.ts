import { acceptedEntries, type RefusedEntry } from './addition-progress.ts'
import { isRegionalVersion } from './regional-version.ts'
import { inSourceOrder, type MigratableEntry, migratableEntries } from './snapshot-entries.ts'
import type { PlaylistEntry, PlaylistItem } from './snapshot-storage.ts'

export interface DifferingEntry {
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
      readonly failedEntries: readonly (DifferingEntry | RefusedEntry)[]
    }
  | {
      readonly status: 'edited-in-destination'
      readonly expectedCount: number
      readonly foundCount: number
      readonly differingEntries?: readonly DifferingEntry[]
    }
  | {
      readonly status: 'left-edited'
      readonly expectedCount: number
      readonly foundCount: number
      readonly failedEntries: readonly (UncopiedEntry | DifferingEntry | RefusedEntry)[]
    }

export function differingEntriesIn(
  verification: PlaylistVerification | null,
): readonly DifferingEntry[] {
  if (verification?.status === 'edited-in-destination') {
    return verification.differingEntries ?? []
  }
  return (verification?.failedEntries ?? []).flatMap((entry) =>
    entry.reason === 'differs-in-destination' ? [entry] : [],
  )
}

export function hasRetryableEntry(verification: PlaylistVerification | null): boolean {
  return (
    verification?.status === 'compared' &&
    verification.failedEntries.some(({ reason }) => reason === 'rejected-by-spotify')
  )
}

type EntryComparison = 'match' | 'regional' | DifferingEntry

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
  refusedEntries: readonly RefusedEntry[] = [],
): PlaylistVerification {
  const expectedEntries = acceptedEntries(migratableEntries(entries), refusedEntries)
  const expectedCount = expectedEntries.length
  const foundCount = foundEntries.length
  if (foundCount !== expectedCount) {
    return { status: 'edited-in-destination', expectedCount, foundCount }
  }
  const comparisons = expectedEntries.map((entry, index) =>
    entryComparison(entry, foundEntries[index]?.item ?? null),
  )
  const differingEntries = comparisons.filter((comparison) => typeof comparison !== 'string')
  return {
    status: 'compared',
    matchCount: comparisons.filter((comparison) => comparison === 'match').length,
    regionalCount: comparisons.filter((comparison) => comparison === 'regional').length,
    failedEntries: inSourceOrder([...refusedEntries, ...differingEntries]),
  }
}
