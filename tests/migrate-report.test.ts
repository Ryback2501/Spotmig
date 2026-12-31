import { expect, it } from 'vitest'

import { destinationLines, jobLines, verificationLines } from '../scripts/sim/migrate-report.ts'
import type { PlaylistItem } from '../src/engine/snapshot-storage.ts'
import { playlistToCopy, unavailableEntry } from './small-snapshot.ts'
import { playlistOf, trackEntry } from './small-source.ts'

it('shows every DESTINATION playlist with the same name', () => {
  const playlists = [
    playlistOf({ name: 'Mix', entries: [trackEntry('a')] }),
    playlistOf({ name: 'Other', entries: [trackEntry('b')] }),
    playlistOf({ name: 'Mix', entries: [] }),
  ]

  expect(destinationLines(playlists, 'Mix')).toEqual([
    'Mix: 1 entries',
    '  0  track    a - The Lanterns',
    'Mix: 0 entries',
  ])
})

it('prints no verification line for a playlist with nothing to copy', () => {
  const playlist = playlistToCopy('Unavailable', [unavailableEntry(0)])

  const job = { playlists: [playlist], categories: [] }

  expect(jobLines(job, new Map([['Unavailable', null]]), new Map())).toEqual([
    'Unavailable: 0 entries copied, 1 skipped',
  ])
})

it('shows a missing item and an item with no artists among the differences', () => {
  const song: PlaylistItem = {
    uri: 'spotify:track:song',
    type: 'track',
    name: 'Song',
    artists: ['Ana', 'Northbound'],
    coverUrl: null,
  }
  const talk: PlaylistItem = { ...song, type: 'episode', name: 'Talk', artists: [] }
  const reason = 'differs-in-destination'

  const lines = verificationLines('Mix', {
    status: 'compared',
    matchCount: 4,
    regionalCount: 1,
    failedEntries: [
      { position: 2, reason, expectedItem: song, foundItem: null },
      { position: 7, reason, expectedItem: talk, foundItem: song },
    ],
  })

  expect(lines).toEqual([
    'Mix: 4 match, 1 same track (different regional version), 2 differences',
    '    position 2 differs-in-destination: expected Song - Ana, Northbound, found (unavailable item)',
    '    position 7 differs-in-destination: expected Talk - -, found Song - Ana, Northbound',
  ])
})
