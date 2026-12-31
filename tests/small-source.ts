import type { FakeAccount, FakeEntry, FakeLibrary, FakePlaylist } from '../src/fake/fake-account.ts'

export function trackEntry(name: string): FakeEntry {
  return {
    is_local: false,
    item: {
      type: 'track',
      uri: `spotify:track:${name}`,
      name,
      artists: [{ name: 'The Lanterns' }],
      album: { images: [] },
    },
  }
}

export function playlistOf(changes: Partial<FakePlaylist>): FakePlaylist {
  return {
    id: 'mix',
    name: 'Mix',
    description: '',
    public: true,
    collaborative: false,
    owner: { id: 'source-user', display_name: 'Source' },
    images: [],
    entries: [],
    ...changes,
  }
}

const EMPTY_LIBRARY: FakeLibrary = {
  tracks: [],
  albums: [],
  artists: [],
  shows: [],
  episodes: [],
  audiobooks: [],
}

export function sourceWithLibrary(library: Partial<FakeLibrary>): FakeAccount {
  return { ...sourceWith(), library: { ...EMPTY_LIBRARY, ...library } }
}

export function sourceWith(...playlists: readonly FakePlaylist[]): FakeAccount {
  return {
    accessToken: 'source-token',
    accountId: 'source-account',
    userId: 'source-user',
    displayName: 'Source',
    playlists,
    library: EMPTY_LIBRARY,
  }
}
