import { describe, expect, it } from 'vitest'

import { playlistVerification } from '../src/engine/playlist-verification.ts'
import type { PlaylistEntry, PlaylistItem } from '../src/engine/snapshot-storage.ts'
import { migratableEntries, unavailableEntry } from './small-snapshot.ts'

function item(name: string, uri = `spotify:track:${name}`): PlaylistItem {
  return { uri, type: 'track', name, artists: ['The Lanterns'], coverUrl: null }
}

function entriesOf(...items: readonly (PlaylistItem | null)[]): readonly PlaylistEntry[] {
  return items.map((entryItem, position) =>
    entryItem === null
      ? unavailableEntry(position)
      : { position, item: entryItem, skipReason: null },
  )
}

describe('playlistVerification', () => {
  it('counts every entry with the same URI as a match', () => {
    expect(playlistVerification(migratableEntries(3), migratableEntries(3))).toEqual({
      status: 'compared',
      matchCount: 3,
      regionalCount: 0,
      failedEntries: [],
    })
  })

  it('matches by URI alone, even when the name changed', () => {
    const foundEntries = entriesOf(item('New name', 'spotify:track:a'))

    expect(playlistVerification(entriesOf(item('a')), foundEntries)).toMatchObject({
      matchCount: 1,
      regionalCount: 0,
    })
  })

  it('counts a regional version apart, and does not fail it', () => {
    const foundEntries = entriesOf(item('a'), item('B', 'spotify:track:b-regional'))

    expect(playlistVerification(entriesOf(item('a'), item('b')), foundEntries)).toEqual({
      status: 'compared',
      matchCount: 1,
      regionalCount: 1,
      failedEntries: [],
    })
  })

  it('leaves out the skipped entries, and reports positions in SOURCE', () => {
    const localEntry: PlaylistEntry = { position: 1, item: item('local'), skipReason: 'local-file' }
    const entries: readonly PlaylistEntry[] = [
      unavailableEntry(0),
      localEntry,
      { position: 2, item: item('a'), skipReason: null },
      { position: 3, item: item('b'), skipReason: null },
      { position: 4, item: item('c'), skipReason: null },
    ]

    expect(playlistVerification(entries, entriesOf(item('a'), item('x'), null))).toEqual({
      status: 'compared',
      matchCount: 1,
      regionalCount: 0,
      failedEntries: [
        {
          position: 3,
          reason: 'differs-in-destination',
          expectedItem: item('b'),
          foundItem: item('x'),
        },
        { position: 4, reason: 'differs-in-destination', expectedItem: item('c'), foundItem: null },
      ],
    })
  })

  it('fails both entries when two changed places', () => {
    const verification = playlistVerification(
      entriesOf(item('a'), item('b')),
      entriesOf(item('b'), item('a')),
    )

    expect(verification).toMatchObject({
      matchCount: 0,
      failedEntries: [{ position: 0 }, { position: 1 }],
    })
  })

  it.each([2, 4])('says the copy was edited when %i entries came back for 3', (foundCount) => {
    expect(playlistVerification(migratableEntries(3), migratableEntries(foundCount))).toEqual({
      status: 'edited-in-destination',
      expectedCount: 3,
      foundCount,
    })
  })

  it('leaves a gap for a refused entry, and compares the later ones with their own item', () => {
    const [first, second, third] = [item('a'), item('b'), item('c')]
    const refusedEntry = { position: 1, reason: 'rejected-by-spotify', status: 400, item: second }

    const verification = playlistVerification(
      entriesOf(first, second, third),
      entriesOf(first, item('x')),
      [{ ...refusedEntry, reason: 'rejected-by-spotify' }],
    )

    expect(verification).toEqual({
      status: 'compared',
      matchCount: 1,
      regionalCount: 0,
      failedEntries: [
        refusedEntry,
        {
          position: 2,
          reason: 'differs-in-destination',
          expectedItem: third,
          foundItem: item('x'),
        },
      ],
    })
  })

  it('counts the gaps when it looks for an edit', () => {
    const refusedEntry = {
      position: 1,
      reason: 'rejected-by-spotify',
      status: 400,
      item: item('b'),
    } as const

    expect(
      playlistVerification(migratableEntries(3), migratableEntries(3), [refusedEntry]),
    ).toEqual({ status: 'edited-in-destination', expectedCount: 2, foundCount: 3 })
  })
})
