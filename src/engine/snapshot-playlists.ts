import type {
  Playlist,
  PlaylistEntry,
  PlaylistSkipReason,
  SnapshotStorage,
  SourceAccount,
} from './snapshot-storage.ts'

export type SnapshotPlaylist =
  | {
      readonly kind: 'to-copy'
      readonly playlist: Playlist
      readonly entries: readonly PlaylistEntry[]
    }
  | { readonly kind: 'to-follow'; readonly playlist: Playlist }
  | { readonly kind: 'skipped'; readonly playlist: Playlist; readonly reason: PlaylistSkipReason }

export function isOwned(playlist: Playlist, account: SourceAccount): boolean {
  return playlist.owner.id === account.userId
}

export async function listedPlaylists(storage: SnapshotStorage): Promise<readonly Playlist[]> {
  const pages = await storage.playlistPages()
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
  storage: SnapshotStorage,
): Promise<SnapshotPlaylist> {
  const reading = await storage.playlistReading(playlist.id)
  if (reading === null || reading.status === 'reading') {
    throw new Error(`the snapshot of playlist "${playlist.name}" is not complete`)
  }
  if (reading.status === 'source-changing') {
    return { kind: 'skipped', playlist, reason: reading.status }
  }
  const pages = await storage.entryPages(playlist.id)
  return { kind: 'to-copy', playlist, entries: pages.flatMap((page) => page.values) }
}

export async function snapshotPlaylists(
  storage: SnapshotStorage,
): Promise<readonly SnapshotPlaylist[]> {
  const account = await storage.account()
  if (account === null) {
    throw new Error('the snapshot has not been started')
  }
  const playlists = await listedPlaylists(storage)
  return Promise.all(
    playlists.map((playlist) =>
      isOwned(playlist, account)
        ? ownedPlaylist(playlist, storage)
        : Promise.resolve<SnapshotPlaylist>({ kind: 'to-follow', playlist }),
    ),
  )
}
