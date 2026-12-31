import { describe, expect, it } from 'vitest'

import {
  type DestinationContent,
  destinationDifference,
} from '../scripts/sim/destination-difference.ts'
import { playlistOf, trackEntry } from './small-source.ts'

const ROCK = playlistOf({ id: 'one', name: 'Rock', entries: ['a', 'b'].map(trackEntry) })
const JAZZ = playlistOf({ id: 'two', name: 'Jazz' })
const CONTENT: DestinationContent = {
  playlists: [ROCK, JAZZ],
  libraryUris: ['spotify:album:x', 'spotify:album:y'],
}

describe('destinationDifference', () => {
  it('is null for the same content, whatever the playlist ids are', () => {
    const playlists = [{ ...ROCK, id: 'three' }, JAZZ]

    expect(destinationDifference(CONTENT, { ...CONTENT, playlists })).toBeNull()
  })

  it.each<[string, Partial<DestinationContent>, RegExp]>([
    [
      'a missing playlist',
      { playlists: [ROCK] },
      /expected playlist "Jazz".*found spotify:album:x/,
    ],
    ['a second copy', { playlists: [ROCK, JAZZ, JAZZ] }, /found playlist "Jazz"/],
    ['another order', { playlists: [JAZZ, ROCK] }, /expected playlist "Rock".*found.*"Jazz"/],
    [
      'other details',
      { playlists: [{ ...ROCK, public: false }, JAZZ] },
      /expected playlist "Rock" .*"public":true.*found playlist "Rock" .*"public":false/,
    ],
    [
      'an entry twice',
      { playlists: [{ ...ROCK, entries: ['a', 'a', 'b'].map(trackEntry) }, JAZZ] },
      /expected spotify:track:b, found spotify:track:a/,
    ],
    [
      'a missing library item',
      { libraryUris: ['spotify:album:x'] },
      /expected spotify:album:y, found nothing/,
    ],
    [
      'one library item too many',
      { libraryUris: [...CONTENT.libraryUris, 'spotify:album:z'] },
      /expected nothing, found spotify:album:z/,
    ],
  ])('says what differs first with %s', (_name, changes, message) => {
    expect(destinationDifference(CONTENT, { ...CONTENT, ...changes })).toMatch(message)
  })
})
