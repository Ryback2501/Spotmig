import type { AccountIds } from '../spotify/account-ids.ts'
import type {
  Playlist,
  PlaylistEntry,
  PlaylistSkipReason,
  SnapshotStorage,
} from './snapshot-storage.ts'

export interface PlaylistToCopy {
  readonly kind: 'to-copy'
  readonly playlist: Playlist
  readonly entries: readonly PlaylistEntry[]
}

export type SnapshotPlaylist =
  | PlaylistToCopy
  | { readonly kind: 'to-follow'; readonly playlist: Playlist }
  | { readonly kind: 'skipped'; readonly playlist: Playlist; readonly reason: PlaylistSkipReason }

export function inCopyOrder<Listed extends SnapshotPlaylist>(
  playlists: readonly Listed[],
): readonly Listed[] {
  return playlists.toReversed()
}

export function isOwned(playlist: Playlist, accountIds: AccountIds): boolean {
  return playlist.owner.id === accountIds.userId
}

export async function listedPlaylists(
  snapshotStorage: SnapshotStorage,
): Promise<readonly Playlist[]> {
  const pages = await snapshotStorage.playlistPages()
  if (pages.at(-1)?.nextOffset !== null) {
    throw new Error('the snapshot of the playlist list is not complete')
  }
  const playlistById = new Map<string, Playlist>()
  for (const playlist of pages.flatMap((page) => page.values)) {
    playlistById.set(playlist.id, playlistById.get(playlist.id) ?? playlist)
  }
  return [...playlistById.values()]
}

async function ownedPlaylist(
  playlist: Playlist,
  snapshotStorage: SnapshotStorage,
): Promise<SnapshotPlaylist> {
  const reading = await snapshotStorage.playlistReading(playlist.id)
  if (reading === null || reading.status === 'reading') {
    throw new Error(`the snapshot of playlist "${playlist.name}" is not complete`)
  }
  if (reading.status === 'source-changing') {
    return { kind: 'skipped', playlist, reason: reading.status }
  }
  const pages = await snapshotStorage.entryPages(playlist.id)
  return { kind: 'to-copy', playlist, entries: pages.flatMap((page) => page.values) }
}

export async function snapshotPlaylists(
  snapshotStorage: SnapshotStorage,
): Promise<readonly SnapshotPlaylist[]> {
  const accountIds = await snapshotStorage.accountIds()
  if (accountIds === null) {
    throw new Error('the snapshot has not been started')
  }
  const playlists = await listedPlaylists(snapshotStorage)
  return Promise.all(
    playlists.map((playlist) =>
      isOwned(playlist, accountIds)
        ? ownedPlaylist(playlist, snapshotStorage)
        : Promise.resolve<SnapshotPlaylist>({ kind: 'to-follow', playlist }),
    ),
  )
}
