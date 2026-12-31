import type {
  Playlist,
  PlaylistEntry,
  PlaylistSkipReason,
  SnapshotStorage,
} from './snapshot-storage.ts'

export type SnapshotPlaylist =
  | {
      readonly kind: 'to-copy'
      readonly playlist: Playlist
      readonly entries: readonly PlaylistEntry[]
    }
  | { readonly kind: 'to-follow'; readonly playlist: Playlist }
  | { readonly kind: 'skipped'; readonly playlist: Playlist; readonly reason: PlaylistSkipReason }

export function snapshotPlaylists(storage: SnapshotStorage): Promise<readonly SnapshotPlaylist[]> {
  return Promise.reject(new Error(`not implemented: playlists in ${typeof storage}`))
}
