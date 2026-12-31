import type { FakeAccount } from './fake-account.ts'

export function demoDestination(): FakeAccount {
  return {
    accessToken: 'fake-token-destination',
    accountId: 'demo-destination-account',
    userId: 'destination',
    displayName: 'Demo Destination',
    playlists: [],
    library: { tracks: [], albums: [], artists: [], shows: [], episodes: [], audiobooks: [] },
  }
}
