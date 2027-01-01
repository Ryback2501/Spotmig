import { describe, expect, it } from 'vitest'

import { PlaylistSnapshot } from '../src/engine/playlist-snapshot.ts'
import { type SnapshotPlaylist, snapshotPlaylists } from '../src/engine/snapshot-playlists.ts'
import type { FakeAccount, FakeImage } from '../src/fake/fake-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import type { HttpClient } from '../src/spotify/http-client.ts'
import { SourceClient } from '../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { SOURCE_IDS } from './account-parts.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { StoppingHttpClient } from './stopping-http-client.ts'
import { withToken } from './with-token.ts'

function snapshotOver(httpClient: HttpClient, storage: MemorySnapshotStorage): PlaylistSnapshot {
  const sourceClient = new SourceClient(withToken(httpClient, 'source-token'))
  return new PlaylistSnapshot(sourceClient, storage, SOURCE_IDS)
}

async function playlistsOf(source: FakeAccount): Promise<readonly SnapshotPlaylist[]> {
  const storage = new MemorySnapshotStorage()
  await snapshotOver(new FakeSpotify(source), storage).take()
  return snapshotPlaylists(storage)
}

function longPlaylist(): FakeAccount {
  const entries = Array.from({ length: 250 }, (_, index) => trackEntry(`track ${index}`))
  return sourceWith(playlistOf({ id: 'long', name: 'Long', entries }), playlistOf({ id: 'empty' }))
}

function changingSource(changes: number): FakeSpotify {
  const spotify = new FakeSpotify(longPlaylist())
  spotify.changeDuringReads('Long', changes)
  return spotify
}

describe('PlaylistSnapshot', () => {
  it('stores the details of a playlist as Spotify sends them', async () => {
    const playlist = playlistOf({
      id: 'focus',
      name: 'Focus',
      description: 'Rock &amp; roll',
      public: false,
      collaborative: true,
      images: [{ url: 'cover', width: 300 }],
    })

    expect(await playlistsOf(sourceWith(playlist))).toMatchObject([
      {
        kind: 'to-copy',
        playlist: {
          id: 'focus',
          name: 'Focus',
          description: 'Rock &amp; roll',
          isPublic: false,
          isCollaborative: true,
          owner: { id: 'source-user', name: 'Source' },
          coverUrl: 'cover',
        },
      },
    ])
  })

  it.each([
    ['missing', null],
    ['empty', ''],
    ['only a space', ' '],
  ])(
    'reads a local file whose title and artist are %s as one with no name',
    async (_form, name) => {
      const namelessFile = {
        type: 'track',
        uri: 'spotify:local:::recording:201',
        name,
        artists: [{ name }],
        album: { images: [] },
      } as const
      const entries = [{ is_local: true, item: namelessFile }, trackEntry('after it')]

      expect(await playlistsOf(sourceWith(playlistOf({ entries })))).toMatchObject([
        {
          entries: [
            { position: 0, skipReason: 'local-file', item: { name: null, artists: [] } },
            { position: 1, skipReason: null, item: { name: 'after it' } },
          ],
        },
      ])
    },
  )

  it('does not leave out an artist with no name when the track is not a local file', async () => {
    const track = {
      type: 'track',
      uri: 'spotify:track:duet',
      name: 'Duet',
      artists: [{ name: 'Ana' }, { name: null }],
      album: { images: [] },
    } as const
    const source = sourceWith(playlistOf({ entries: [{ is_local: false, item: track }] }))

    await expect(playlistsOf(source)).rejects.toThrow('no text in "name"')
  })

  it('stores tracks, episodes, local files and unavailable items with their position', async () => {
    const episode = {
      type: 'episode',
      uri: 'spotify:episode:e',
      name: 'Pilot',
      images: [],
    } as const
    const entries = [
      trackEntry('one'),
      { ...trackEntry('mine'), is_local: true },
      { is_local: false, item: null },
      { is_local: false, item: episode },
    ]

    const [playlist] = await playlistsOf(sourceWith(playlistOf({ entries })))

    expect(playlist).toMatchObject({
      entries: [
        {
          position: 0,
          item: {
            uri: 'spotify:track:one',
            type: 'track',
            name: 'one',
            artists: ['The Lanterns'],
            coverUrl: null,
          },
          skipReason: null,
        },
        { position: 1, item: { name: 'mine' }, skipReason: 'local-file' },
        { position: 2, item: null, skipReason: 'unavailable' },
        { position: 3, item: { type: 'episode', name: 'Pilot', artists: [] }, skipReason: null },
      ],
    })
  })

  it.each<[string, readonly FakeImage[], string | null]>([
    [
      'the smallest one at least 64 px wide',
      [
        { url: 'large', width: 640 },
        { url: 'tiny', width: 32 },
        { url: 'small', width: 64 },
        { url: 'medium', width: 300 },
      ],
      'small',
    ],
    [
      'the first one when none is wide enough',
      [
        { url: 'unknown', width: null },
        { url: 'tiny', width: 32 },
      ],
      'unknown',
    ],
    ['none when there is no image', [], null],
  ])('stores as cover image %s', async (_choice, images, coverUrl) => {
    expect(await playlistsOf(sourceWith(playlistOf({ images })))).toMatchObject([
      { playlist: { coverUrl } },
    ])
  })

  it('stores the cover image of a track from its album, and of an episode from itself', async () => {
    const images = [
      { url: 'large', width: 640 },
      { url: 'small', width: 64 },
    ]
    const track = {
      type: 'track',
      uri: 'spotify:track:t',
      name: 'Song',
      artists: [{ name: 'The Lanterns' }],
      album: { images },
    } as const
    const episode = { type: 'episode', uri: 'spotify:episode:e', name: 'Pilot', images } as const
    const entries = [
      { is_local: false, item: track },
      { is_local: false, item: episode },
    ]

    expect(await playlistsOf(sourceWith(playlistOf({ entries })))).toMatchObject([
      {
        entries: [
          { item: { type: 'track', coverUrl: 'small' } },
          { item: { type: 'episode', coverUrl: 'small' } },
        ],
      },
    ])
  })

  it('stores a public playlist that is not collaborative as such', async () => {
    const playlist = playlistOf({ public: true, collaborative: false })

    expect(await playlistsOf(sourceWith(playlist))).toMatchObject([
      { playlist: { isPublic: true, isCollaborative: false } },
    ])
  })

  it('reads every page of the playlist list', async () => {
    const playlists = Array.from({ length: 51 }, (_, index) => playlistOf({ id: `mix-${index}` }))

    const snapshot = await playlistsOf(sourceWith(...playlists))

    expect(snapshot).toHaveLength(51)
    expect(snapshot.at(-1)).toMatchObject({ playlist: { id: 'mix-50' } })
  })

  it('fails instead of losing entries when an answer does not say whether more pages follow', async () => {
    const httpClient: HttpClient = {
      send: () =>
        Promise.resolve({ status: 200, body: { account_id: 'account', id: 'user', items: [] } }),
    }

    await expect(snapshotOver(httpClient, new MemorySnapshotStorage()).take()).rejects.toThrow(
      /"next"/,
    )
  })

  it('records a playlist of another user as to follow, without its entries', async () => {
    const followed = playlistOf({ owner: { id: 'friend', display_name: 'Friend' } })

    const [playlist] = await playlistsOf(sourceWith(followed))

    expect(playlist).toMatchObject({ kind: 'to-follow' })
    expect(playlist).not.toHaveProperty('entries')
  })
})

describe('PlaylistSnapshot of a playlist that changes while it is read', () => {
  it.each([1, 2])('ends with the plain result after %i changes', async (changes) => {
    const storage = new MemorySnapshotStorage()

    await snapshotOver(changingSource(changes), storage).take()

    const [changed] = await snapshotPlaylists(storage)
    const [plain] = await playlistsOf(longPlaylist())
    expect(changed).toEqual(plain)
  })

  it('skips it after 3 reads, and still completes the others', async () => {
    const httpClient = new StoppingHttpClient(changingSource(3), Infinity)
    const storage = new MemorySnapshotStorage()

    await snapshotOver(httpClient, storage).take()

    expect(await snapshotPlaylists(storage)).toMatchObject([
      { kind: 'skipped', playlist: { name: 'Long' }, reason: 'source-changing' },
      { kind: 'to-copy', playlist: { id: 'empty' } },
    ])
    expect(httpClient.urls.filter((url) => url.includes('/long/items'))).toHaveLength(9)
  })
})

describe('PlaylistSnapshot after an interruption', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
    'continues after request %i without repeating a request',
    async (stopAfter) => {
      const spotify = changingSource(1)
      const storage = new MemorySnapshotStorage()
      const stopped = new StoppingHttpClient(spotify, stopAfter)
      const continued = new StoppingHttpClient(spotify, Infinity)

      await expect(snapshotOver(stopped, storage).take()).rejects.toThrow('stopped')
      await snapshotOver(continued, storage).take()

      expect(stopped.urls.length + continued.urls.length).toBe(11)
      expect((await snapshotPlaylists(storage))[0]).toEqual((await playlistsOf(longPlaylist()))[0])
    },
  )

  it.each([0, 1, 2])(
    'gives no playlists while the snapshot is unfinished after %i requests',
    async (stopAfter) => {
      const playlists = Array.from({ length: 101 }, (_, index) =>
        playlistOf({ id: `mix-${index}`, owner: { id: 'friend', display_name: 'Friend' } }),
      )
      const storage = new MemorySnapshotStorage()
      const stopped = new StoppingHttpClient(new FakeSpotify(sourceWith(...playlists)), stopAfter)
      await expect(snapshotOver(stopped, storage).take()).rejects.toThrow('stopped')

      await expect(snapshotPlaylists(storage)).rejects.toThrow(/not complete/)
    },
  )

  it('lists a playlist once when a new one pushes it onto the next page', async () => {
    const playlists = Array.from({ length: 60 }, (_, index) => playlistOf({ id: `mix-${index}` }))
    const storage = new MemorySnapshotStorage()
    const stopped = new StoppingHttpClient(new FakeSpotify(sourceWith(...playlists)), 1)
    await expect(snapshotOver(stopped, storage).take()).rejects.toThrow('stopped')

    const changed = new FakeSpotify(sourceWith(playlistOf({ id: 'new' }), ...playlists))
    await snapshotOver(changed, storage).take()

    const ids = (await snapshotPlaylists(storage)).map(({ playlist }) => playlist.id)
    expect(ids).toEqual(playlists.map(({ id }) => id))
  })

  it('sends nothing more once the snapshot is complete', async () => {
    const storage = new MemorySnapshotStorage()
    await snapshotOver(new FakeSpotify(longPlaylist()), storage).take()
    const httpClient = new StoppingHttpClient(new FakeSpotify(longPlaylist()), Infinity)

    await snapshotOver(httpClient, storage).take()

    expect(httpClient.urls).toEqual([])
  })
})
