import { describe, expect, it } from 'vitest'

import {
  entriesWithAddition,
  entriesWithRegionalTracks,
  entriesWithReplacement,
} from '../src/fake/entry-changes.ts'
import type { FakeEntry } from '../src/fake/fake-account.ts'
import { trackEntry } from './small-source.ts'

const EPISODE_ENTRY: FakeEntry = {
  is_local: false,
  item: { type: 'episode', uri: 'spotify:episode:talk', name: 'Talk', images: [] },
}

function itemNames(entries: readonly FakeEntry[]): readonly (string | null | undefined)[] {
  return entries.map(({ item }) => item?.name)
}

describe('entriesWithRegionalTracks', () => {
  it('gives the first tracks another URI, and names in upper case with doubled spaces', () => {
    const entries = [EPISODE_ENTRY, trackEntry('one song'), trackEntry('two'), trackEntry('three')]

    const changedEntries = entriesWithRegionalTracks(entries, 2)

    expect(changedEntries).toMatchObject([
      EPISODE_ENTRY,
      { item: { type: 'track', name: 'ONE  SONG', artists: [{ name: 'THE  LANTERNS' }] } },
      { item: { type: 'track', name: 'TWO', artists: [{ name: 'THE  LANTERNS' }] } },
      entries[3],
    ])
    expect(changedEntries[1]?.item?.uri).not.toBe(entries[1]?.item?.uri)
    expect(changedEntries[2]?.item?.uri).not.toBe(entries[2]?.item?.uri)
  })
})

describe('entriesWithRegionalTracks with a duplicated track', () => {
  it('changes only the first of its places', () => {
    const entry = trackEntry('a')

    const changedEntries = entriesWithRegionalTracks([entry, entry], 1)

    expect(itemNames(changedEntries)).toEqual(['A', 'a'])
  })
})

describe('entriesWithReplacement', () => {
  it('puts another track in the place of one entry', () => {
    const changedEntries = entriesWithReplacement(['a', 'b', 'c'].map(trackEntry), 1)

    expect(itemNames(changedEntries)).toEqual(['a', expect.not.stringMatching(/^[abc]$/), 'c'])
    expect(changedEntries[1]?.item?.type).toBe('track')
    expect(changedEntries[1]?.item?.uri).not.toBe('spotify:track:b')
  })
})

describe('entriesWithAddition', () => {
  it('adds one other track at the end', () => {
    const changedEntries = entriesWithAddition(['a', 'b'].map(trackEntry))

    expect(itemNames(changedEntries)).toEqual(['a', 'b', expect.not.stringMatching(/^[ab]$/)])
    expect(changedEntries[2]?.item?.type).toBe('track')
  })
})
