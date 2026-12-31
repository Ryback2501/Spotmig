import { describe, expect, it } from 'vitest'

import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../src/engine/source-snapshot.ts'
import { demoAccount } from '../src/fake/demo-account.ts'
import type { FakeAccount, FakeArtist } from '../src/fake/fake-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import type { HttpClient } from '../src/spotify/http-client.ts'
import { SourceClient } from '../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { accountIdsOf } from './account-parts.ts'
import { playlistOf, sourceWith, sourceWithLibrary } from './small-source.ts'
import { StoppingHttpClient } from './stopping-http-client.ts'
import { withToken } from './with-token.ts'

const IMAGES = [
  { url: 'large', width: 640 },
  { url: 'small', width: 64 },
]
const ADDED_AT = '2026-01-02T03:04:05Z'

async function snapshotFrom(httpClient: HttpClient, source: FakeAccount): Promise<SourceSnapshot> {
  const snapshotStorage = new MemorySnapshotStorage()
  const sourceClient = new SourceClient(withToken(httpClient, source.accessToken))
  await takeSourceSnapshot(sourceClient, snapshotStorage, accountIdsOf(source))
  return sourceSnapshot(snapshotStorage)
}

function snapshotOf(source: FakeAccount): Promise<SourceSnapshot> {
  return snapshotFrom(new FakeSpotify(source), source)
}

function followedArtist(id: string): FakeArtist {
  return { type: 'artist', id, uri: `spotify:artist:${id}`, name: `Artist ${id}`, images: IMAGES }
}

function savedShow(id: string) {
  const show = { uri: `spotify:show:${id}`, name: `Show ${id}`, publisher: 'Radio', images: IMAGES }
  return { added_at: ADDED_AT, show: { type: 'show' as const, ...show } }
}

describe('the snapshot of the library categories', () => {
  it('stores a liked song with its artists, its album cover and its date', async () => {
    const track = {
      type: 'track',
      uri: 'spotify:track:t',
      name: 'Song',
      artists: [{ name: 'One' }, { name: 'Two' }],
      album: { images: IMAGES },
    } as const

    const { categories } = await snapshotOf(
      sourceWithLibrary({ tracks: [{ added_at: ADDED_AT, track }] }),
    )

    expect(categories.likedSongs).toEqual({
      status: 'complete',
      entries: [
        {
          position: 0,
          item: {
            uri: 'spotify:track:t',
            type: 'track',
            name: 'Song',
            artists: ['One', 'Two'],
            coverUrl: 'small',
          },
          skipReason: null,
          addedAt: ADDED_AT,
        },
      ],
    })
  })

  it('keeps the position, the date and the reason of an unavailable liked song', async () => {
    const { categories } = await snapshotOf(
      sourceWithLibrary({ tracks: [{ added_at: ADDED_AT, track: null }] }),
    )

    expect(categories.likedSongs.entries).toEqual([
      { position: 0, item: null, skipReason: 'unavailable', addedAt: ADDED_AT },
    ])
  })

  it('stores the artists, the publisher or the authors of each kind of item', async () => {
    const album = { uri: 'spotify:album:a', name: 'Album', artists: [{ name: 'Band' }] }
    const episode = { uri: 'spotify:episode:e', name: 'Pilot', images: IMAGES }
    const audiobook = {
      uri: 'spotify:show:book',
      name: 'Book',
      authors: [{ name: 'Writer' }],
      narrators: [{ name: 'Reader' }],
    }

    const { categories } = await snapshotOf(
      sourceWithLibrary({
        albums: [{ added_at: ADDED_AT, album: { type: 'album', ...album, images: IMAGES } }],
        artists: [followedArtist('x')],
        shows: [savedShow('s')],
        episodes: [{ added_at: ADDED_AT, episode: { type: 'episode', ...episode } }],
        audiobooks: [{ type: 'audiobook', ...audiobook, images: IMAGES }],
      }),
    )

    const cover = { coverUrl: 'small' }
    expect(categories.albums.entries).toMatchObject([
      { item: { type: 'album', artists: ['Band'], ...cover }, addedAt: ADDED_AT },
    ])
    expect(categories.artists.entries).toMatchObject([
      { item: { type: 'artist', name: 'Artist x', artists: [], ...cover }, addedAt: null },
    ])
    expect(categories.podcasts.entries).toMatchObject([
      { item: { type: 'show', artists: ['Radio'], ...cover }, addedAt: ADDED_AT },
    ])
    expect(categories.episodes.entries).toMatchObject([
      { item: { type: 'episode', artists: [], ...cover }, addedAt: ADDED_AT },
    ])
    expect(categories.audiobooks.entries).toMatchObject([
      { item: { type: 'audiobook', artists: ['Writer'], ...cover }, addedAt: null },
    ])
  })

  it('lists the followed playlists as a category, with positions of their own', async () => {
    const owner = { id: 'friend', display_name: 'Friend' }
    const source = sourceWith(
      playlistOf({ id: 'mine' }),
      playlistOf({ id: 'theirs', name: 'Theirs', owner, images: IMAGES }),
    )

    expect((await snapshotOf(source)).categories.followedPlaylists).toEqual({
      status: 'complete',
      entries: [
        {
          position: 0,
          item: {
            uri: 'spotify:playlist:theirs',
            type: 'playlist',
            name: 'Theirs',
            artists: [],
            coverUrl: 'small',
          },
          skipReason: null,
          addedAt: null,
        },
      ],
    })
  })

  it('reads every page, by offset and by cursor, and numbers the entries across pages', async () => {
    const ids = Array.from({ length: 101 }, (_, index) => `id-${index}`)

    const { categories } = await snapshotOf(
      sourceWithLibrary({ artists: ids.map(followedArtist), shows: ids.map(savedShow) }),
    )

    const positions = ids.map((_, index) => index)
    expect(categories.artists.entries.map(({ position }) => position)).toEqual(positions)
    expect(categories.artists.entries.at(-1)).toMatchObject({ item: { name: 'Artist id-100' } })
    expect(categories.podcasts.entries.map(({ position }) => position)).toEqual(positions)
    expect(categories.podcasts.entries.at(-1)).toMatchObject({ item: { name: 'Show id-100' } })
  })

  it('keeps SOURCE positions when Spotify sends a page with fewer entries than asked for', async () => {
    const pages = new Map([
      ['0', { items: [savedShow('a')], next: 'more' }],
      ['50', { items: [savedShow('b')], next: null }],
    ])
    const source = sourceWithLibrary({})
    const fakeSpotify = new FakeSpotify(source)
    const shortPages: HttpClient = {
      send: (request) => {
        const url = new URL(request.url)
        const body = pages.get(url.searchParams.get('offset') ?? '')
        return url.pathname.endsWith('/me/shows')
          ? Promise.resolve({ status: 200, body })
          : fakeSpotify.send(request)
      },
    }

    expect((await snapshotFrom(shortPages, source)).categories.podcasts.entries).toMatchObject([
      { position: 0, item: { name: 'Show a' } },
      { position: 50, item: { name: 'Show b' } },
    ])
  })
})

describe('the snapshot of a response that lacks something', () => {
  function answering(path: string, body: unknown): HttpClient {
    const fakeSpotify = new FakeSpotify(sourceWithLibrary({}))
    return {
      send: (request) =>
        new URL(request.url).pathname.endsWith(path)
          ? Promise.resolve({ status: 200, body })
          : fakeSpotify.send(request),
    }
  }

  it('stores a podcast without a publisher, with no artists', async () => {
    const show = { uri: 'spotify:show:s', name: 'Show', images: IMAGES }
    const httpClient = answering('/me/shows', { items: [{ added_at: ADDED_AT, show }], next: null })

    const { categories } = await snapshotFrom(httpClient, sourceWithLibrary({}))

    expect(categories.podcasts.entries).toMatchObject([{ item: { name: 'Show', artists: [] } }])
  })

  it('stores a null audiobook as unavailable, and the others as usual', async () => {
    const audiobook = { uri: 'spotify:show:b', name: 'Book', authors: [], images: IMAGES }
    const httpClient = answering('/me/audiobooks', { items: [null, audiobook], next: null })

    const { categories } = await snapshotFrom(httpClient, sourceWithLibrary({}))

    expect(categories.audiobooks.entries).toMatchObject([
      { position: 0, item: null, skipReason: 'unavailable', addedAt: null },
      { position: 1, item: { name: 'Book' }, skipReason: null },
    ])
  })

  it('ends the followed artists when there is no next page, whatever the cursor says', async () => {
    const page = { items: [followedArtist('x')], next: null, cursors: {} }

    const { categories } = await snapshotFrom(
      answering('/me/following', { artists: page }),
      sourceWithLibrary({}),
    )

    expect(categories.artists).toMatchObject({ status: 'complete', entries: [{ position: 0 }] })
  })

  it('fails instead of losing artists when a next page has no cursor', async () => {
    const page = { items: [followedArtist('x')], next: 'more', cursors: {} }

    await expect(
      snapshotFrom(answering('/me/following', { artists: page }), sourceWithLibrary({})),
    ).rejects.toThrow(/"after"/)
  })
})

describe('the snapshot of a category that cannot be read', () => {
  it.each([
    ['podcasts', '/me/shows', 403],
    ['podcasts', '/me/shows', 404],
    ['episodes', '/me/episodes', 403],
    ['episodes', '/me/episodes', 404],
    ['audiobooks', '/me/audiobooks', 403],
    ['audiobooks', '/me/audiobooks', 404],
  ] as const)('marks %s unavailable when %s answers %i', async (category, path, status) => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    fakeSpotify.refuseReads(path, status)

    const { categories } = await snapshotFrom(fakeSpotify, demoAccount())

    const plain = await snapshotOf(demoAccount())
    expect(categories).toEqual({
      ...plain.categories,
      [category]: { status: 'unavailable', entries: [] },
    })
  })

  it('keeps no entries of a category refused on its second page', async () => {
    const ids = Array.from({ length: 60 }, (_, index) => `id-${index}`)
    const source = sourceWithLibrary({ shows: ids.map(savedShow) })
    const fakeSpotify = new FakeSpotify(source)
    const refusingSecondPage: HttpClient = {
      send: (request) =>
        /shows.*offset=50/.test(request.url)
          ? Promise.resolve({ status: 403, body: {} })
          : fakeSpotify.send(request),
    }

    const { categories } = await snapshotFrom(refusingSecondPage, source)

    expect(categories.podcasts).toEqual({ status: 'unavailable', entries: [] })
  })

  it.each([
    ['/me/tracks', 403],
    ['/me/albums', 404],
    ['/me/following', 403],
    ['/me/audiobooks', 500],
  ])('stops the snapshot when %s answers %i', async (path, status) => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    fakeSpotify.refuseReads(path, status)

    await expect(snapshotFrom(fakeSpotify, demoAccount())).rejects.toThrow(`status ${status}`)
  })
})

describe('the whole snapshot after an interruption', () => {
  const { accessToken } = demoAccount()
  const accountIds = accountIdsOf(demoAccount())

  it.each(Array.from({ length: 17 }, (_, index) => index + 1))(
    'continues after request %i without repeating a request',
    async (stopAfter) => {
      const fakeSpotify = new FakeSpotify(demoAccount())
      fakeSpotify.refuseReads('/me/shows', 403)
      const snapshotStorage = new MemorySnapshotStorage()
      const stopped = new StoppingHttpClient(fakeSpotify, stopAfter)
      const continued = new StoppingHttpClient(fakeSpotify, Infinity)
      const stoppedClient = new SourceClient(withToken(stopped, accessToken))
      const continuedClient = new SourceClient(withToken(continued, accessToken))

      await expect(takeSourceSnapshot(stoppedClient, snapshotStorage, accountIds)).rejects.toThrow(
        'stopped',
      )
      await expect(sourceSnapshot(snapshotStorage)).rejects.toThrow(/not complete/)
      await takeSourceSnapshot(continuedClient, snapshotStorage, accountIds)

      const requestedUrls = [...stopped.urls, ...continued.urls]
      expect(requestedUrls).toHaveLength(18)
      expect(new Set(requestedUrls).size).toBe(18)
      expect(await sourceSnapshot(snapshotStorage)).toEqual(
        await snapshotFrom(fakeSpotify, demoAccount()),
      )
    },
  )
})
