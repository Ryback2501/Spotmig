import type { Selection } from '../src/engine/selection.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from '../src/engine/snapshot-playlists.ts'
import type { CategoryEntry, Playlist, PlaylistEntry } from '../src/engine/snapshot-storage.ts'
import type {
  CategoryName,
  SnapshotCategory,
  SourceSnapshot,
} from '../src/engine/source-snapshot.ts'

const EMPTY_CATEGORY: SnapshotCategory = { status: 'complete', entries: [] }

export function playlistNamed(name: string, id = name): Playlist {
  return {
    id,
    name,
    description: '',
    isPublic: true,
    isCollaborative: false,
    owner: { id: 'source-user', name: 'Source' },
    coverUrl: null,
    version: 'version-1',
  }
}

export function migratableEntries(count: number): readonly PlaylistEntry[] {
  return Array.from({ length: count }, (_, position) => ({
    position,
    item: {
      uri: `spotify:track:${position}`,
      type: 'track',
      name: `Song ${position}`,
      artists: ['The Lanterns'],
      coverUrl: null,
    },
    skipReason: null,
  }))
}

export function unavailableEntry(position: number): PlaylistEntry & CategoryEntry {
  return { position, item: null, skipReason: 'unavailable', addedAt: null }
}

export function playlistToCopy(name: string, entries: readonly PlaylistEntry[]): PlaylistToCopy {
  return { kind: 'to-copy', playlist: playlistNamed(name), entries }
}

export function categoryOf(count: number): SnapshotCategory {
  const entries = migratableEntries(count).map(({ position, item }) => ({
    position,
    item,
    skipReason: null,
    addedAt: null,
  }))
  return { status: 'complete', entries }
}

export function snapshotOf(
  playlists: readonly SnapshotPlaylist[],
  categories: Partial<Record<CategoryName, SnapshotCategory>> = {},
): SourceSnapshot {
  return {
    account: { accountId: 'source-account', userId: 'source-user' },
    playlists,
    categories: {
      likedSongs: EMPTY_CATEGORY,
      albums: EMPTY_CATEGORY,
      artists: EMPTY_CATEGORY,
      followedPlaylists: EMPTY_CATEGORY,
      podcasts: EMPTY_CATEGORY,
      episodes: EMPTY_CATEGORY,
      audiobooks: EMPTY_CATEGORY,
      ...categories,
    },
  }
}

export function selectionOf(
  playlistIds: readonly string[],
  categoryNames: readonly CategoryName[] = [],
): Selection {
  return { playlistIds: new Set(playlistIds), categoryNames: new Set(categoryNames) }
}
