import { describe, expect, it } from 'vitest'

import { selectionFrom } from '../scripts/sim/selection-option.ts'
import type { SnapshotPlaylist } from '../src/engine/snapshot-playlists.ts'
import { migratableEntries, playlistNamed, playlistToCopy, selectionOf } from './small-snapshot.ts'

const LIBRARY = [
  'likedSongs',
  'albums',
  'artists',
  'followedPlaylists',
  'podcasts',
  'episodes',
  'audiobooks',
] as const

const PLAYLISTS: readonly SnapshotPlaylist[] = [
  playlistToCopy('Jazz', migratableEntries(1)),
  playlistToCopy('Rock, pop', migratableEntries(1)),
  { kind: 'to-copy', playlist: playlistNamed('Twice', 'twice-1'), entries: [] },
  { kind: 'skipped', playlist: playlistNamed('Twice', 'twice-2'), reason: 'source-changing' },
  { kind: 'to-follow', playlist: playlistNamed('Followed') },
]
const OWNED_IDS = ['Jazz', 'Rock, pop', 'twice-1', 'twice-2']

describe('the --select option', () => {
  it.each([
    ['liked', 'likedSongs'],
    ['albums', 'albums'],
    ['artists', 'artists'],
    ['followed', 'followedPlaylists'],
    ['podcasts', 'podcasts'],
    ['episodes', 'episodes'],
    ['audiobooks', 'audiobooks'],
  ] as const)('selects one category with %s', (text, categoryName) => {
    expect(selectionFrom(text, PLAYLISTS)).toEqual(selectionOf([], [categoryName]))
  })

  it('selects every owned playlist with playlists', () => {
    expect(selectionFrom('playlists', PLAYLISTS)).toEqual(selectionOf(OWNED_IDS))
  })

  it('selects every category except playlists with library', () => {
    expect(selectionFrom('library', PLAYLISTS)).toEqual(selectionOf([], LIBRARY))
  })

  it('selects everything with all, and nothing with none', () => {
    expect(selectionFrom('all', PLAYLISTS)).toEqual(selectionOf(OWNED_IDS, LIBRARY))
    expect(selectionFrom('none', PLAYLISTS)).toEqual(selectionOf([]))
  })

  it('selects everything the list names, each once', () => {
    expect(selectionFrom('liked,playlists:Jazz,albums,liked,playlists:Jazz', PLAYLISTS)).toEqual(
      selectionOf(['Jazz'], ['likedSongs', 'albums']),
    )
  })

  it.each(['playlists:Jazz', 'playlists:"Jazz"'])('selects one playlist with %s', (text) => {
    expect(selectionFrom(text, PLAYLISTS)).toEqual(selectionOf(['Jazz']))
  })

  it('selects a playlist with a comma in its name when the name is in quotes', () => {
    expect(selectionFrom('albums,playlists:"Rock, pop",liked', PLAYLISTS)).toEqual(
      selectionOf(['Rock, pop'], ['albums', 'likedSongs']),
    )
  })

  it('selects every owned playlist with the same name', () => {
    expect(selectionFrom('playlists:Twice', PLAYLISTS)).toEqual(selectionOf(['twice-1', 'twice-2']))
  })

  it.each([
    ['songs', /"songs"/],
    ['liked,Albums', /"Albums"/],
    ['playlists:Nope', /"Nope"/],
    ['playlists:jazz', /"jazz"/],
    ['playlists:Followed', /"Followed"/],
    ['none,liked', /"none"/],
    ['', /empty/],
    ['liked,,albums', /empty/],
    ['liked,', /empty/],
    ['playlists:', /empty/],
    ['playlists:""', /empty/],
  ])('refuses "%s" and names what is wrong', (text, wrongPart) => {
    expect(() => selectionFrom(text, PLAYLISTS)).toThrow(wrongPart)
  })
})
