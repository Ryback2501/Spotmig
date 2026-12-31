import { expect, it } from 'vitest'

import { destinationLines } from '../scripts/sim/migrate-report.ts'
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
