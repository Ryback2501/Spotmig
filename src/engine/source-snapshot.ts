import type { SourceClient } from '../spotify/source-client.ts'
import type { SnapshotPlaylist } from './snapshot-playlists.ts'
import type {
  CategoryEntry,
  ReadCategoryName,
  SnapshotStorage,
  SourceAccount,
} from './snapshot-storage.ts'

export type CategoryName = ReadCategoryName | 'followedPlaylists'

export interface SnapshotCategory {
  readonly status: 'complete' | 'unavailable'
  readonly entries: readonly CategoryEntry[]
}

export interface SourceSnapshot {
  readonly account: SourceAccount
  readonly playlists: readonly SnapshotPlaylist[]
  readonly categories: Readonly<Record<CategoryName, SnapshotCategory>>
}

export function takeSourceSnapshot(
  sourceClient: SourceClient,
  snapshotStorage: SnapshotStorage,
): Promise<void> {
  const parts = [typeof sourceClient, typeof snapshotStorage]
  return Promise.reject(new Error(`not implemented: whole snapshot with ${parts.join(' ')}`))
}

export function sourceSnapshot(snapshotStorage: SnapshotStorage): Promise<SourceSnapshot> {
  return Promise.reject(new Error(`not implemented: whole snapshot in ${typeof snapshotStorage}`))
}
