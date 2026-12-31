import type {
  FakeAccount,
  FakeEntry,
  FakeEpisode,
  FakePlaylist,
  FakeTrack,
} from './fake-account.ts'

const NAME_STARTS = [
  'Midnight',
  'Golden',
  'Silent',
  'Electric',
  'Paper',
  'Velvet',
  'Broken',
  'Distant',
  'Crimson',
  'Hollow',
  'Restless',
  'Silver',
  'Burning',
  'Frozen',
  'Wild',
  'Faded',
]
const NAME_ENDS = [
  'Highway',
  'River',
  'Mirror',
  'Summer',
  'Letters',
  'Harbour',
  'Skyline',
  'Garden',
  'Thunder',
  'Lullaby',
  'Compass',
  'Shadows',
  'Carnival',
  'Horizon',
  'Embers',
  'Tide',
]
const ARTIST_NAMES = [
  'The Lanterns',
  'Marla Voss',
  'Northbound',
  'Los Faroles',
  'Ada & the Tides',
  'Kite Season',
  'Copper Fox',
]

const SOURCE_OWNER = { id: 'source', display_name: 'Demo Source' }

function elementAt(values: readonly string[], index: number): string {
  const element = values[index % values.length]
  if (element === undefined) {
    throw new Error('the demo library needs at least one name')
  }
  return element
}

function demoTrack(number: number): FakeTrack {
  const nameEnd = elementAt(NAME_ENDS, number + Math.floor(number / NAME_STARTS.length))
  return {
    type: 'track',
    uri: `spotify:track:demo${number}`,
    name: `${elementAt(NAME_STARTS, number)} ${nameEnd}`,
    artists: [{ name: elementAt(ARTIST_NAMES, number) }],
    album: { images: [] },
  }
}

function trackEntries(count: number): readonly FakeEntry[] {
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

function demoPlaylists(): readonly FakePlaylist[] {
  const defaults = { description: '', public: true, collaborative: false, images: [] }
  return [
    {
      ...defaults,
      id: 'road-trip',
      name: 'Road trip',
      description: 'Everything we sang on the way',
      owner: SOURCE_OWNER,
      entries: roadTripEntries(),
    },
    {
      ...defaults,
      id: 'short-list',
      name: 'Short list',
      owner: SOURCE_OWNER,
      entries: trackEntries(5),
    },
    {
      ...defaults,
      id: 'focus',
      name: 'Focus',
      description: 'Rock &amp; roll',
      public: false,
      collaborative: true,
      owner: SOURCE_OWNER,
      entries: trackEntries(12),
    },
    {
      ...defaults,
      id: 'friends-mix',
      name: "Friends' mix",
      owner: { id: 'friend', display_name: 'Demo Friend' },
      entries: trackEntries(30),
    },
    {
      ...defaults,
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
    accessToken: 'demo-source-token',
    accountId: 'demo-source-account',
    userId: SOURCE_OWNER.id,
    playlists: demoPlaylists(),
    library: { tracks: [], albums: [], artists: [], shows: [], episodes: [], audiobooks: [] },
  }
}
