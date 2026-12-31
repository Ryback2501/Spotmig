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
  const pages = await storage.playlistPages()
  if (pages.at(-1)?.nextOffset !== null) {
    throw new Error('the snapshot of the playlist list is not complete')
  }
  return Promise.all(
    pages
      .flatMap((page) => page.values)
      .map((playlist) =>
        isOwned(playlist, account)
          ? ownedPlaylist(playlist, storage)
          : Promise.resolve<SnapshotPlaylist>({ kind: 'to-follow', playlist }),
      ),
  )
}
