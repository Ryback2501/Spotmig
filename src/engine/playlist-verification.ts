import type { PlaylistEntry, PlaylistItem } from './snapshot-storage.ts'

export interface FailedEntry {
  readonly position: number
  readonly reason: 'differs-in-destination'
  readonly expectedItem: PlaylistItem
  readonly foundItem: PlaylistItem | null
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

export function playlistVerification(
  entries: readonly PlaylistEntry[],
  foundEntries: readonly PlaylistEntry[],
): PlaylistVerification {
  throw new Error(`not implemented: ${entries.length} and ${foundEntries.length} entries`)
}
