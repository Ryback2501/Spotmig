import { describe, expect, it } from 'vitest'

import { isRegionalVersion } from '../src/engine/regional-version.ts'
import type { PlaylistItem } from '../src/engine/snapshot-storage.ts'

const CAFE: PlaylistItem = {
  uri: 'spotify:track:cafe',
  type: 'track',
  name: 'Caf\u00e9 del Mar',
  artists: ['Ana', 'Los Faroles'],
  coverUrl: null,
}

describe('isRegionalVersion', () => {
  it.each<[string, Partial<PlaylistItem>]>([
    ['the same names', {}],
    ['another letter case', { name: 'CAF\u00c9 DEL MAR', artists: ['ANA', 'LOS FAROLES'] }],
    ['an accent written as two characters', { name: 'Cafe\u0301 del Mar' }],
    ['more spaces', { name: ' Caf\u00e9  del \t Mar ', artists: ['Ana ', 'Los  Faroles'] }],
    ['another cover', { coverUrl: 'https://i.scdn.co/image/other' }],
  ])('accepts %s', (_difference, changes) => {
    expect(isRegionalVersion(CAFE, { ...CAFE, uri: 'spotify:track:other', ...changes })).toBe(true)
  })

  it.each<[string, Partial<PlaylistItem>]>([
    ['another name', { name: 'Caf\u00e9 del Mar (Live)' }],
    ['a name without its accent', { name: 'Cafe del Mar' }],
    ['another type', { type: 'episode' }],
    ['another artist', { artists: ['Ana', 'Northbound'] }],
    ['the artists in another order', { artists: ['Los Faroles', 'Ana'] }],
    ['one artist less', { artists: ['Ana'] }],
    ['one artist more', { artists: ['Ana', 'Los Faroles', 'Northbound'] }],
    ['the artists joined in one name', { artists: ['Ana, Los Faroles'] }],
    ['no name', { name: null }],
  ])('refuses %s', (_difference, changes) => {
    expect(isRegionalVersion(CAFE, { ...CAFE, uri: 'spotify:track:other', ...changes })).toBe(false)
  })

  it('refuses two items with no name, because nothing says they are the same', () => {
    const nameless = { ...CAFE, name: null }

    expect(isRegionalVersion(nameless, { ...nameless, uri: 'spotify:track:other' })).toBe(false)
  })
})
