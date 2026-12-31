import type { AccountIds } from '../spotify/account-ids.ts'
import type { SourceClient } from '../spotify/source-client.ts'
import { LibrarySnapshot } from './library-snapshot.ts'
import { PlaylistSnapshot } from './playlist-snapshot.ts'
import { type SnapshotPlaylist, snapshotPlaylists } from './snapshot-playlists.ts'
import type {
  CategoryEntry,
  ReadCategoryName,
  SnapshotStorage,
  SourceAccount,
} from './snapshot-storage.ts'

export const CATEGORY_NAMES = [
  'likedSongs',
  'albums',
  'artists',
  'followedPlaylists',
  'podcasts',
  'episodes',
  'audiobooks',
] as const

export type CategoryName = (typeof CATEGORY_NAMES)[number]

export interface SnapshotCategory {
  readonly status: 'complete' | 'unavailable'
  readonly entries: readonly CategoryEntry[]
}

export interface SourceSnapshot {
  readonly account: SourceAccount
  readonly playlists: readonly SnapshotPlaylist[]
  readonly categories: Readonly<Record<CategoryName, SnapshotCategory>>
}

export async function takeSourceSnapshot(
  sourceClient: SourceClient,
  snapshotStorage: SnapshotStorage,
  sourceAccountIds?: AccountIds,
): Promise<void> {
  await new PlaylistSnapshot(sourceClient, snapshotStorage, sourceAccountIds).take()
  await new LibrarySnapshot(sourceClient, snapshotStorage).take()
}

async function readCategory(
  name: ReadCategoryName,
  snapshotStorage: SnapshotStorage,
): Promise<SnapshotCategory> {
  if (await snapshotStorage.isCategoryUnavailable(name)) {
    return { status: 'unavailable', entries: [] }
  }
  const pages = await snapshotStorage.categoryPages(name)
  if (pages.at(-1)?.nextStart !== null) {
    throw new Error(`the snapshot of the category "${name}" is not complete`)
  }
  return { status: 'complete', entries: pages.flatMap((page) => page.entries) }
}

function followedPlaylists(playlists: readonly SnapshotPlaylist[]): SnapshotCategory {
  const entries = playlists
    .filter(({ kind }) => kind === 'to-follow')
    .map(({ playlist }, position): CategoryEntry => {
      const { id, name, coverUrl } = playlist
      const uri = `spotify:playlist:${id}`
      const item = { uri, type: 'playlist', name, artists: [], coverUrl } as const
      return { position, item, skipReason: null, addedAt: null }
    })
  return { status: 'complete', entries }
}

export async function sourceSnapshot(snapshotStorage: SnapshotStorage): Promise<SourceSnapshot> {
  const account = await snapshotStorage.account()
  if (account === null) {
    throw new Error('the snapshot has not been started')
  }
  const playlists = await snapshotPlaylists(snapshotStorage)
  return {
    account,
    playlists,
    categories: {
      likedSongs: await readCategory('likedSongs', snapshotStorage),
      albums: await readCategory('albums', snapshotStorage),
      artists: await readCategory('artists', snapshotStorage),
      followedPlaylists: followedPlaylists(playlists),
      podcasts: await readCategory('podcasts', snapshotStorage),
      episodes: await readCategory('episodes', snapshotStorage),
      audiobooks: await readCategory('audiobooks', snapshotStorage),
    },
  }
}
