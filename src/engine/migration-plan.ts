import type { Selection } from './selection.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'
import type { EntrySkipReason } from './snapshot-storage.ts'
import type { CategoryName, SnapshotCategory, SourceSnapshot } from './source-snapshot.ts'

export interface PlannedCategory extends SnapshotCategory {
  readonly name: CategoryName
}

export interface SkippedEntry {
  readonly container:
    | { readonly kind: 'playlist'; readonly name: string }
    | { readonly kind: 'category'; readonly name: CategoryName }
  readonly position: number
  readonly itemName: string | null
  readonly reason: EntrySkipReason
}

export interface RequestEstimate {
  readonly fast: number
  readonly exactOrder: number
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

export function migrationPlan(snapshot: SourceSnapshot, selection: Selection): MigrationPlan {
  throw new Error(`not implemented: plan of ${typeof snapshot} and ${typeof selection}`)
}
