import { expect, it } from 'vitest'

import { destinationLines, jobLines, verificationLines } from '../scripts/sim/migrate-report.ts'
import type { PlaylistItem } from '../src/engine/snapshot-storage.ts'
import { playlistToCopy, unavailableEntry } from './small-snapshot.ts'
import { playlistOf, trackEntry } from './small-source.ts'

const SONG: PlaylistItem = {
  uri: 'spotify:track:song',
  type: 'track',
  name: 'Song',
  artists: ['Ana', 'Northbound'],
  coverUrl: null,
}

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

it.each([
  [
    'waits for a choice',
    { status: 'edited-in-destination', expectedCount: 1, foundCount: 2 } as const,
    'Mix: 1 entries copied, 1 skipped',
  ],
  [
    'is left as it is',
    {
      status: 'left-edited',
      expectedCount: 1,
      foundCount: 2,
      failedEntries: [
        { position: 2, reason: 'edited-in-destination', item: { ...SONG, name: 'Last song' } },
      ],
    } as const,
    'Mix: 1 entries copied, 1 skipped, 1 failed',
  ],
  [
    'is left as it is after every entry was confirmed',
    { status: 'left-edited', expectedCount: 2, foundCount: 3, failedEntries: [] } as const,
    'Mix: 2 entries copied, 1 skipped, 0 failed',
  ],
])('counts what was copied to an edited playlist that %s', (_state, verification, countsLine) => {
  const entries = [
    { position: 0, item: SONG, skipReason: null },
    unavailableEntry(1),
    { position: 2, item: SONG, skipReason: null },
  ]
  const job = { playlists: [playlistToCopy('Mix', entries)], categories: [] }
  const { expectedCount, foundCount } = verification

  expect(jobLines(job, new Map([['Mix', verification]]), new Map())).toEqual([
    countsLine,
    `Mix: edited-in-destination (expected ${expectedCount}, found ${foundCount})`,
  ])
})

it('shows a missing item and an item with no artists among the differences', () => {
  const talk: PlaylistItem = { ...SONG, type: 'episode', name: 'Talk', artists: [] }
  const reason = 'differs-in-destination'

  const lines = verificationLines('Mix', {
    status: 'compared',
    matchCount: 4,
    regionalCount: 1,
    failedEntries: [
      { position: 2, reason, expectedItem: SONG, foundItem: null },
      { position: 7, reason, expectedItem: talk, foundItem: SONG },
    ],
  })

  expect(lines).toEqual([
    'Mix: 4 match, 1 same track (different regional version), 2 differences',
    '    position 2 differs-in-destination: expected Song - Ana, Northbound, found (unavailable item)',
    '    position 7 differs-in-destination: expected Talk - -, found Song - Ana, Northbound',
  ])
})

it('names the gaps apart from the differences, and lists the refused entries first', () => {
  const entries = [0, 1, 2].map((position) => ({ position, item: SONG, skipReason: null }))
  const job = { playlists: [playlistToCopy('Mix', entries)], categories: [] }
  const verification = {
    status: 'compared',
    matchCount: 1,
    regionalCount: 0,
    failedEntries: [
      { position: 0, reason: 'rejected-by-spotify', status: 404, item: SONG },
      { position: 2, reason: 'differs-in-destination', expectedItem: SONG, foundItem: null },
    ],
  } as const

  expect(jobLines(job, new Map([['Mix', verification]]), new Map())).toEqual([
    'Mix: 2 entries copied, 0 skipped, 1 failed',
    '    position 0 rejected-by-spotify (404): Song - Ana, Northbound',
    'Mix: 1 match, 0 same track (different regional version), 1 difference, 1 gap at position 0',
    '    position 2 differs-in-destination: expected Song - Ana, Northbound, found (unavailable item)',
  ])
})
