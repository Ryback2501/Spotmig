import { describe, expect, it } from 'vitest'

import { NOTHING_ADDED } from '../src/engine/addition-progress.ts'
import type { SnapshotPlaylist } from '../src/engine/snapshot-playlists.ts'
import { sourceSnapshot, takeSourceSnapshot } from '../src/engine/source-snapshot.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import type { FakeAccount, FakeEntry, FakePlaylist } from '../src/fake/fake-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../src/spotify/http-client.ts'
import { SourceClient } from '../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { accountIdsOf } from './account-parts.ts'
import { migrationParts } from './migration-parts.ts'
import { playlistNamed } from './small-snapshot.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { withToken } from './with-token.ts'

const NULL_ENTRY: FakeEntry = { is_local: false, item: null }
const CHANGING_PLAYLIST: SnapshotPlaylist = {
  kind: 'skipped',
  playlist: playlistNamed('Changing'),
  reason: 'source-changing',
}

class RecordingHttpClient implements HttpClient {
  readonly requests: HttpRequest[] = []
  mostRequestsInFlight = 0
  private readonly fakeSpotify: FakeSpotify
  private requestsInFlight = 0

  constructor(fakeSpotify: FakeSpotify) {
    this.fakeSpotify = fakeSpotify
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    this.requests.push(request)
    this.requestsInFlight += 1
    this.mostRequestsInFlight = Math.max(this.mostRequestsInFlight, this.requestsInFlight)
    await Promise.resolve()
    this.requestsInFlight -= 1
    return this.fakeSpotify.send(request)
  }

  sentLines(): readonly string[] {
    return this.requests.map(({ method, url }) => `${method} ${new URL(url).pathname.slice(3)}`)
  }

  sentBodies(path: RegExp): readonly unknown[] {
    return this.requests
      .filter(({ method, url }) => method === 'POST' && path.test(url))
      .map(({ body }) => body)
  }
}

function namedPlaylist(name: string, changes: Partial<FakePlaylist> = {}): FakePlaylist {
  return playlistOf({ id: name, name, entries: [trackEntry(`${name} song`)], ...changes })
}

async function preparedMigration(
  sourcePlaylists: readonly FakePlaylist[],
  destination: FakeAccount = demoDestination(),
) {
  const source = sourceWith(...sourcePlaylists)
  const fakeSpotify = new FakeSpotify(source, destination)
  const snapshotStorage = new MemorySnapshotStorage()
  await takeSourceSnapshot(
    new SourceClient(withToken(fakeSpotify, source.accessToken)),
    snapshotStorage,
    accountIdsOf(source),
  )
  const { playlists } = await sourceSnapshot(snapshotStorage)
  const httpClient = new RecordingHttpClient(fakeSpotify)
  const { migrationStorage, playlistMigration: migration } = migrationParts(
    withToken(httpClient, destination.accessToken),
  )
  return { playlists, fakeSpotify, httpClient, migrationStorage, migration }
}

describe('PlaylistMigration order', () => {
  it('copies the last playlist first, and reads each one back before the next', async () => {
    const { playlists, httpClient, fakeSpotify, migration } = await preparedMigration([
      namedPlaylist('Rock'),
      namedPlaylist('Jazz'),
    ])

    await migration.run(playlists)

    expect(
      httpClient.sentLines().map((line) => line.replace(/playlists\/.+\/items/, 'items')),
    ).toEqual([
      'GET /me/playlists',
      'POST /me/playlists',
      'POST /items',
      'GET /items',
      'POST /me/playlists',
      'POST /items',
      'GET /items',
    ])
    expect(fakeSpotify.destinationPlaylists()).toMatchObject([
      { name: 'Jazz', entries: [{ item: { name: 'Jazz song' } }] },
      { name: 'Rock', entries: [{ item: { name: 'Rock song' } }] },
    ])
  })

  it('adds up to 100 entries at a time, in order, with the duplicates', async () => {
    const names = Array.from({ length: 201 }, (_, position) => `song ${position % 150}`)
    const { playlists, httpClient, fakeSpotify, migration } = await preparedMigration([
      namedPlaylist('Rock', { entries: names.map(trackEntry) }),
    ])

    await migration.run(playlists)

    expect(httpClient.sentBodies(/\/items$/)).toMatchObject([
      { uris: { length: 100 } },
      { uris: { length: 100 } },
      { uris: { length: 1 } },
    ])
    expect(httpClient.mostRequestsInFlight).toBe(1)
    expect(fakeSpotify.destinationPlaylists()[0]?.entries.map(({ item }) => item?.name)).toEqual(
      names,
    )
  })

  it('never sends a skipped entry', async () => {
    const { playlists, httpClient, migration } = await preparedMigration([
      namedPlaylist('Rock', {
        entries: [
          trackEntry('a'),
          { ...trackEntry('local'), is_local: true },
          NULL_ENTRY,
          trackEntry('b'),
        ],
      }),
    ])

    await migration.run(playlists)

    expect(httpClient.sentBodies(/\/items$/)).toEqual([
      { uris: ['spotify:track:a', 'spotify:track:b'] },
    ])
  })

  it('creates a playlist with nothing to copy, and adds nothing', async () => {
    const { playlists, httpClient, fakeSpotify, migration } = await preparedMigration([
      namedPlaylist('Empty', { entries: [] }),
      namedPlaylist('Unavailable', { entries: [NULL_ENTRY] }),
    ])

    await migration.run(playlists)

    expect(fakeSpotify.destinationPlaylists().map(({ name }) => name)).toEqual([
      'Unavailable',
      'Empty',
    ])
    expect(httpClient.sentBodies(/\/items$/)).toEqual([])
  })
})

describe('PlaylistMigration creation', () => {
  it('sends the name, the flags and the decoded description', async () => {
    const { playlists, httpClient, migration } = await preparedMigration([
      namedPlaylist('Rock', { description: 'Rock &amp; roll', public: false }),
    ])

    await migration.run(playlists)

    expect(httpClient.sentBodies(/\/me\/playlists$/)).toEqual([
      { name: 'Rock', public: false, collaborative: false, description: 'Rock & roll' },
    ])
  })

  it('leaves out an empty description', async () => {
    const { playlists, httpClient, migration } = await preparedMigration([namedPlaylist('Rock')])

    await migration.run(playlists)

    expect(httpClient.sentBodies(/\/me\/playlists$/)).toEqual([
      { name: 'Rock', public: true, collaborative: false },
    ])
  })

  it('makes a collaborative playlist private, even when SOURCE says it is public', async () => {
    const { playlists, httpClient, migration } = await preparedMigration([
      namedPlaylist('Team', { public: true, collaborative: true }),
    ])

    await migration.run(playlists)

    expect(httpClient.sentBodies(/\/me\/playlists$/)).toEqual([
      { name: 'Team', public: false, collaborative: true },
    ])
  })
})

describe('PlaylistMigration storage', () => {
  it('stores the ids of every existing playlist before the first write', async () => {
    const existingPlaylists = Array.from({ length: 51 }, (_, number) =>
      namedPlaylist(`existing-${number}`),
    )
    const destination = { ...demoDestination(), playlists: existingPlaylists }
    const { playlists, httpClient, migrationStorage, migration } = await preparedMigration(
      [namedPlaylist('Rock')],
      destination,
    )

    await migration.run(playlists)

    expect(await migrationStorage.existingPlaylistIds()).toEqual(
      existingPlaylists.map(({ id }) => id),
    )
    expect(httpClient.sentLines().slice(0, 3)).toEqual([
      'GET /me/playlists',
      'GET /me/playlists',
      'POST /me/playlists',
    ])
    expect(httpClient.requests[0]?.url).toContain('limit=50')
  })

  it('has stored the existing ids when the first write is refused', async () => {
    const destination = { ...demoDestination(), playlists: [namedPlaylist('existing')] }
    const { playlists, fakeSpotify, migrationStorage } = await preparedMigration(
      [namedPlaylist('Rock')],
      destination,
    )
    const refusingHttpClient: HttpClient = {
      send: (request) =>
        request.method === 'POST'
          ? Promise.resolve({ status: 500, body: {} })
          : fakeSpotify.send(request),
    }
    const { playlistMigration: migration } = migrationParts(
      withToken(refusingHttpClient, destination.accessToken),
      migrationStorage,
    )

    await expect(migration.run(playlists)).rejects.toThrow(/POST.*500/)

    expect(await migrationStorage.existingPlaylistIds()).toEqual(['existing'])
  })

  it('stores which copy belongs to a playlist before its entries are added', async () => {
    const source = namedPlaylist('Rock', { entries: [trackEntry('a')] })
    const { playlists, fakeSpotify, migrationStorage } = await preparedMigration([source])
    const refusingHttpClient: HttpClient = {
      send: (request) =>
        request.url.endsWith('/items')
          ? Promise.resolve({ status: 500, body: {} })
          : fakeSpotify.send(request),
    }
    const { playlistMigration: migration } = migrationParts(
      withToken(refusingHttpClient, demoDestination().accessToken),
      migrationStorage,
    )

    await expect(migration.run(playlists)).rejects.toThrow(/items.*500/)

    const [copy] = fakeSpotify.destinationPlaylists()
    expect(copy?.name).toBe('Rock')
    expect(await migrationStorage.destinationPlaylistId('Rock')).toBe(copy?.id)
    expect(await migrationStorage.processedPlaylistIds()).toEqual([])
  })
})

describe('PlaylistMigration verification', () => {
  it('reads every page of a copy back after its last add, and stores the result', async () => {
    const names = Array.from({ length: 101 }, (_, position) => `song ${position}`)
    const { playlists, httpClient, migrationStorage, migration } = await preparedMigration([
      namedPlaylist('Rock', { entries: names.map(trackEntry) }),
    ])

    await migration.run(playlists)

    const readUrls = httpClient.requests.slice(4).map(({ method, url }) => `${method} ${url}`)
    expect(readUrls).toEqual([
      expect.stringMatching(/^GET .*\/items\?limit=100&offset=0&/),
      expect.stringMatching(/^GET .*\/items\?limit=100&offset=100&/),
    ])
    expect(await migrationStorage.playlistVerification('Rock')).toEqual({
      status: 'compared',
      matchCount: 101,
      regionalCount: 0,
      failedEntries: [],
    })
  })

  it('does not read back a playlist with nothing to copy', async () => {
    const { playlists, httpClient, migrationStorage, migration } = await preparedMigration([
      namedPlaylist('Unavailable', { entries: [NULL_ENTRY] }),
    ])

    await migration.run(playlists)

    expect(httpClient.sentLines()).toEqual(['GET /me/playlists', 'POST /me/playlists'])
    expect(await migrationStorage.playlistVerification('Unavailable')).toBeNull()
    expect(await migrationStorage.processedPlaylistIds()).toEqual(['Unavailable'])
  })

  it('stores an entry that differs with its position in SOURCE, and does not try again', async () => {
    const { playlists, httpClient, fakeSpotify, migrationStorage, migration } =
      await preparedMigration([
        namedPlaylist('Rock', { entries: [NULL_ENTRY, trackEntry('a'), trackEntry('b')] }),
      ])
    fakeSpotify.changeBeforeReadBack('Rock', (entries) => [...entries.slice(0, 1), NULL_ENTRY])

    await migration.run(playlists)
    const requestCount = httpClient.requests.length
    await migration.run(playlists)

    expect(await migrationStorage.playlistVerification('Rock')).toMatchObject({
      matchCount: 1,
      failedEntries: [
        {
          position: 2,
          reason: 'differs-in-destination',
          expectedItem: { name: 'b' },
          foundItem: null,
        },
      ],
    })
    expect(httpClient.requests).toHaveLength(requestCount)
  })

  it('stores that a copy was edited, and goes on with the next playlist', async () => {
    const { playlists, fakeSpotify, migrationStorage, migration } = await preparedMigration([
      namedPlaylist('Rock'),
      namedPlaylist('Jazz'),
    ])
    fakeSpotify.changeBeforeReadBack('Jazz', (entries) => [...entries, ...entries])

    await migration.run(playlists)

    expect(await migrationStorage.playlistVerification('Jazz')).toEqual({
      status: 'edited-in-destination',
      expectedCount: 1,
      foundCount: 2,
    })
    expect(await migrationStorage.playlistVerification('Rock')).toMatchObject({ matchCount: 1 })
    expect(await migrationStorage.processedPlaylistIds()).toEqual(['Jazz', 'Rock'])
  })

  it('does not count a playlist as processed when reading it back fails', async () => {
    const { playlists, fakeSpotify, migrationStorage } = await preparedMigration([
      namedPlaylist('Rock'),
    ])
    const refusingHttpClient: HttpClient = {
      send: (request) =>
        request.method === 'GET' && request.url.includes('/items')
          ? Promise.resolve({ status: 500, body: {} })
          : fakeSpotify.send(request),
    }
    const { playlistMigration: migration } = migrationParts(
      withToken(refusingHttpClient, demoDestination().accessToken),
      migrationStorage,
    )

    await expect(migration.run(playlists)).rejects.toThrow(/GET.*items.*500/)

    expect(await migrationStorage.playlistVerification('Rock')).toBeNull()
    expect(await migrationStorage.processedPlaylistIds()).toEqual([])
  })
})

describe('PlaylistMigration later runs', () => {
  it('copies only what no earlier run has processed, and reads DESTINATION once', async () => {
    const { playlists, httpClient, fakeSpotify, migrationStorage, migration } =
      await preparedMigration([namedPlaylist('Rock'), namedPlaylist('Jazz'), namedPlaylist('Folk')])
    await migration.run(playlists.slice(1, 2))

    await migration.run(playlists)

    expect(fakeSpotify.destinationPlaylists().map(({ name }) => name)).toEqual([
      'Jazz',
      'Folk',
      'Rock',
    ])
    expect(await migrationStorage.processedPlaylistIds()).toEqual(['Jazz', 'Folk', 'Rock'])
    expect(httpClient.sentLines().filter((line) => line === 'GET /me/playlists')).toHaveLength(1)
  })

  it('counts a changing playlist as processed, without creating it', async () => {
    const { playlists, fakeSpotify, migrationStorage, migration } = await preparedMigration([
      namedPlaylist('Rock'),
    ])

    await migration.run([...playlists, CHANGING_PLAYLIST])

    expect(await migrationStorage.processedPlaylistIds()).toEqual(['Changing', 'Rock'])
    expect(fakeSpotify.destinationPlaylists().map(({ name }) => name)).toEqual(['Rock'])
  })

  it('sends nothing when there is nothing to copy', async () => {
    const { httpClient, migration } = await preparedMigration([namedPlaylist('Rock')])

    await migration.run([])
    await migration.run([CHANGING_PLAYLIST])

    expect(httpClient.requests).toEqual([])
  })
})

describe('PlaylistMigration resuming a copy', () => {
  it('goes on with the copy it had created, and verifies it', async () => {
    const { playlists, fakeSpotify, httpClient, migrationStorage, migration } =
      await preparedMigration([namedPlaylist('Rock', { entries: ['a', 'b'].map(trackEntry) })])
    const refusingHttpClient: HttpClient = {
      send: (request) =>
        request.url.endsWith('/items')
          ? Promise.resolve({ status: 403, body: {} })
          : fakeSpotify.send(request),
    }
    const { playlistMigration: refusedMigration } = migrationParts(
      withToken(refusingHttpClient, demoDestination().accessToken),
      migrationStorage,
    )
    await expect(refusedMigration.run(playlists)).rejects.toThrow(/items.*403/)

    await migration.run(playlists)

    expect(httpClient.sentLines()).not.toContain('POST /me/playlists')
    expect(fakeSpotify.destinationPlaylists()).toMatchObject([
      { name: 'Rock', entries: [{ item: { name: 'a' } }, { item: { name: 'b' } }] },
    ])
    expect(await migrationStorage.playlistVerification('Rock')).toMatchObject({ matchCount: 2 })
  })

  it('stores that the copy was edited, adds nothing, and copies the next playlist', async () => {
    const { playlists, fakeSpotify, migrationStorage, migration } = await preparedMigration([
      namedPlaylist('Rock'),
      namedPlaylist('Jazz', { entries: ['a', 'b'].map(trackEntry) }),
    ])
    await migration.run(playlists.slice(1))
    const copyId = (await migrationStorage.destinationPlaylistId('Jazz')) ?? ''
    await migrationStorage.replacePlaylistCopy('Jazz')
    await migrationStorage.saveDestinationPlaylistId('Jazz', copyId)
    await migrationStorage.saveAdditionProgress('Jazz', {
      ...NOTHING_ADDED,
      confirmedCount: 1,
    })

    await migration.run(playlists)

    expect(await migrationStorage.playlistVerification('Jazz')).toEqual({
      status: 'edited-in-destination',
      expectedCount: 1,
      foundCount: 2,
    })
    expect(fakeSpotify.destinationPlaylists().map(({ name }) => name)).toEqual(['Jazz', 'Rock'])
    expect(await migrationStorage.processedPlaylistIds()).toEqual(['Jazz', 'Rock'])
  })
})
