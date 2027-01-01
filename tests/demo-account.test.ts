import { describe, expect, it } from 'vitest'

import { demoAccount } from '../src/fake/demo-account.ts'

it('gives the demo playlists their flags, descriptions and owners, in listing order', () => {
  const { userId, playlists } = demoAccount()

  expect(userId).toBe('source')
  expect(playlists).toMatchObject([
    { name: 'Road trip', public: true, collaborative: false, owner: { id: 'source' } },
    { name: 'Short list', public: true, description: '', owner: { id: 'source' } },
    {
      name: 'Focus',
      public: false,
      collaborative: true,
      description: 'Rock &amp; roll',
      owner: { id: 'source' },
    },
    { name: "Friends' mix", owner: { id: 'friend' } },
    { name: 'Team jams', collaborative: true, owner: { id: 'teammate' } },
  ])
})

describe('the demo library', () => {
  const { accessToken, library } = demoAccount()

  it('has a token with the prefix of every fake token', () => {
    expect(accessToken).toBe('fake-token-source')
  })

  it('has the entries of each category, with one unavailable liked song', () => {
    expect(library.tracks).toHaveLength(120)
    expect(library.tracks.findIndex(({ track }) => track === null)).toBe(30)
    expect(library.tracks.filter(({ track }) => track === null)).toHaveLength(1)
    expect(library.albums).toHaveLength(30)
    expect(library.artists).toHaveLength(60)
    expect(library.shows).toHaveLength(5)
    expect(library.episodes).toHaveLength(10)
    expect(library.audiobooks).toHaveLength(4)
  })

  it.each([
    ['liked songs', library.tracks, 120],
    ['albums', library.albums, 30],
    ['podcasts', library.shows, 5],
    ['episodes', library.episodes, 10],
  ])('has a different date for each of its %s', (_category, entries, count) => {
    expect(new Set(entries.map(({ added_at }) => added_at)).size).toBe(count)
  })

  it('has images of several widths for each kind of item', () => {
    const imageLists = [
      library.tracks[0]?.track?.album.images,
      library.albums[0]?.album.images,
      library.artists[0]?.images,
      library.shows[0]?.show.images,
      library.episodes[0]?.episode.images,
      library.audiobooks[0]?.images,
    ]

    expect(imageLists.map((images) => images?.map(({ width }) => width))).toEqual(
      Array.from({ length: 6 }, () => [640, 300, 64]),
    )
  })

  it('has its images in their own addresses, so showing them asks nobody', () => {
    const { tracks, albums } = demoAccount().library

    expect(tracks[0]?.track?.album.images[0]?.url).toMatch(/^data:image\/svg\+xml,/)
    expect(albums[0]?.album.images[0]?.url).toMatch(/^data:image\/svg\+xml,/)
  })
})
