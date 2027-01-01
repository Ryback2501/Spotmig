import { demoAccount, PLAYLIST_DEFAULTS, SOURCE_OWNER, trackEntries } from './demo-account.ts'
import { demoTrack } from './demo-items.ts'
import { addedAt, numbersTo } from './demo-library.ts'
import type { FakeAccount } from './fake-account.ts'

const ENTRY_COUNT = 5000
const LIKED_SONG_COUNT = 3000

export function largeDemoAccount(): FakeAccount {
  return {
    ...demoAccount(),
    playlists: [
      {
        ...PLAYLIST_DEFAULTS,
        id: 'everything',
        name: 'Everything',
        owner: SOURCE_OWNER,
        entries: trackEntries(ENTRY_COUNT),
      },
    ],
    library: {
      tracks: numbersTo(LIKED_SONG_COUNT).map((number) => ({
        added_at: addedAt(number),
        track: demoTrack(number),
      })),
      albums: [],
      artists: [],
      shows: [],
      episodes: [],
      audiobooks: [],
    },
  }
}
