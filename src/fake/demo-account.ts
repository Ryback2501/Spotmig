import { demoTrack } from './demo-items.ts'
import { demoLibrary } from './demo-library.ts'
import type {
  FakeAccount,
  FakeEntry,
  FakeEpisode,
  FakePlaylist,
  FakeTrack,
} from './fake-account.ts'

export const SOURCE_OWNER = { id: 'source', display_name: 'Demo Source' }

export function trackEntries(count: number): readonly FakeEntry[] {
  return Array.from({ length: count }, (_, number) => ({
    is_local: false,
    item: demoTrack(number),
  }))
}

function roadTripEntries(): readonly FakeEntry[] {
  const localFile: FakeTrack = {
    type: 'track',
    uri: 'spotify:local:Garage+Band:Demos:Kitchen+Recording:201',
    name: 'Kitchen Recording',
    artists: [{ name: 'Garage Band' }],
    album: { images: [] },
  }
  const episode: FakeEpisode = {
    type: 'episode',
    uri: 'spotify:episode:demo1',
    name: 'Songs for the Open Road',
    images: [],
  }
  const duplicatedTrack: FakeEntry = { is_local: false, item: demoTrack(10) }
  return trackEntries(250)
    .with(11, duplicatedTrack)
    .with(120, { is_local: true, item: localFile })
    .with(180, duplicatedTrack)
    .with(200, { is_local: false, item: null })
    .with(249, { is_local: false, item: episode })
}

export const PLAYLIST_DEFAULTS = {
  description: '',
  public: true,
  collaborative: false,
  images: [],
}

function demoPlaylists(): readonly FakePlaylist[] {
  return [
    {
      ...PLAYLIST_DEFAULTS,
      id: 'road-trip',
      name: 'Road trip',
      description: 'Everything we sang on the way',
      owner: SOURCE_OWNER,
      entries: roadTripEntries(),
    },
    {
      ...PLAYLIST_DEFAULTS,
      id: 'short-list',
      name: 'Short list',
      owner: SOURCE_OWNER,
      entries: trackEntries(5),
    },
    {
      ...PLAYLIST_DEFAULTS,
      id: 'focus',
      name: 'Focus',
      description: 'Rock &amp; roll',
      public: false,
      collaborative: true,
      owner: SOURCE_OWNER,
      entries: trackEntries(12),
    },
    {
      ...PLAYLIST_DEFAULTS,
      id: 'friends-mix',
      name: "Friends' mix",
      owner: { id: 'friend', display_name: 'Demo Friend' },
      entries: trackEntries(30),
    },
    {
      ...PLAYLIST_DEFAULTS,
      id: 'team-jams',
      name: 'Team jams',
      public: false,
      collaborative: true,
      owner: { id: 'teammate', display_name: 'Demo Teammate' },
      entries: trackEntries(40),
    },
  ]
}

export function demoAccount(): FakeAccount {
  return {
    accessToken: 'fake-token-source',
    accountId: 'demo-source-account',
    userId: SOURCE_OWNER.id,
    displayName: SOURCE_OWNER.display_name,
    playlists: demoPlaylists(),
    library: demoLibrary(),
  }
}
