import type { FakeAccount } from './fake-account.ts'

export function demoOtherAccount(): FakeAccount {
  return {
    accessToken: 'fake-token-other',
    accountId: 'demo-other-account',
    userId: 'other',
    playlists: [],
    library: { tracks: [], albums: [], artists: [], shows: [], episodes: [], audiobooks: [] },
  }
}
