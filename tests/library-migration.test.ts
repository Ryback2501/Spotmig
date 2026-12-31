import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import type { PlannedCategory } from '../src/engine/migration-plan.ts'
import type { CategoryEntry } from '../src/engine/snapshot-storage.ts'
import type { CategoryName } from '../src/engine/source-snapshot.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../src/spotify/http-client.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { migrationParts } from './migration-parts.ts'
import { categoryOf, unavailableEntry } from './small-snapshot.ts'
import { withToken } from './with-token.ts'

interface SentRequest {
  readonly target: string
  readonly uris: readonly string[]
  readonly sentAt: number
}

class LibraryHttpClient implements HttpClient {
  readonly requests: SentRequest[] = []
  readonly refusedUris = new Set<string>()
  readonly forbiddenUris = new Set<string>()
  readonly unsavedUris: Set<string>
  private readonly clock: SimulatedClock

  constructor(clock: SimulatedClock, unsavedUris: readonly string[]) {
    this.clock = clock
    this.unsavedUris = new Set(unsavedUris)
  }

  send({ method, url }: HttpRequest): Promise<HttpResponse> {
    const { pathname, searchParams } = new URL(url)
    const uris = (searchParams.get('uris') ?? '').split(',')
    this.requests.push({ target: `${method} ${pathname}`, uris, sentAt: this.clock.now() })
    if (method === 'PUT' && uris.some((sentUri) => this.refusedUris.has(sentUri))) {
      return Promise.resolve({ status: 400, body: {} })
    }
    if (uris.some((sentUri) => this.forbiddenUris.has(sentUri))) {
      return Promise.resolve({ status: 403, body: {} })
    }
    const body = method === 'GET' ? uris.map((uri) => !this.unsavedUris.has(uri)) : null
    return Promise.resolve({ status: 200, body })
  }

  sentCounts(): readonly string[] {
    return this.requests.map(({ target, uris }) => `${target} ${uris.length}`)
  }
}

const SAVE = 'PUT /v1/me/library'
const CHECK = 'GET /v1/me/library/contains'

function uri(category: CategoryName, position: number): string {
  return `spotify:${category}:${position}`
}

function entriesOf(category: CategoryName, count: number): readonly CategoryEntry[] {
  return categoryOf(count).entries.map((entry) =>
    entry.item === null
      ? entry
      : { ...entry, item: { ...entry.item, uri: uri(category, entry.position) } },
  )
}

function plannedCategory(name: CategoryName, count: number): PlannedCategory {
  return { name, status: 'complete', entries: entriesOf(name, count) }
}

function preparedMigration(unsavedUris: readonly string[] = []) {
  const clock = new SimulatedClock()
  const httpClient = new LibraryHttpClient(clock, unsavedUris)
  const migrationStorage = new MemoryMigrationStorage()
  const { libraryMigration: migration } = migrationParts(
    withToken(httpClient, 'destination-token'),
    migrationStorage,
    clock,
  )
  return { httpClient, migrationStorage, migration }
}

describe('LibraryMigration saves', () => {
  it('saves one category after another, 40 items at a time, in saving order', async () => {
    const { httpClient, migration } = preparedMigration()

    await migration.run([plannedCategory('albums', 81), plannedCategory('artists', 40)], 'fast')

    expect(httpClient.sentCounts()).toEqual([`${SAVE} 40`, `${SAVE} 40`, `${SAVE} 1`, `${SAVE} 40`])
    expect(httpClient.requests.slice(0, 3).flatMap(({ uris }) => uris)).toEqual(
      Array.from({ length: 81 }, (_, index) => uri('albums', 80 - index)),
    )
  })

  it('never sends a skipped item, and counts what it saved', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration()
    const [firstEntry, , lastEntry] = entriesOf('likedSongs', 3)
    const entries = [firstEntry, unavailableEntry(1), lastEntry].filter(
      (entry) => entry !== undefined,
    )

    await migration.run([{ name: 'likedSongs', status: 'complete', entries }], 'fast')

    expect(httpClient.requests.map(({ uris }) => uris)).toEqual([
      [uri('likedSongs', 2), uri('likedSongs', 0)],
    ])
    expect(await migrationStorage.categoryResult('likedSongs')).toEqual({
      status: 'saved',
      savedCount: 2,
      failedItems: [],
    })
  })

  it('sends nothing for a category that is unavailable or has nothing to save', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration()

    await migration.run(
      [
        { name: 'podcasts', status: 'unavailable', entries: [] },
        { name: 'episodes', status: 'complete', entries: [unavailableEntry(0)] },
      ],
      'fast',
    )

    expect(httpClient.requests).toEqual([])
    expect(await migrationStorage.categoryResult('podcasts')).toEqual({ status: 'unavailable' })
    expect(await migrationStorage.categoryResult('episodes')).toEqual({
      status: 'saved',
      savedCount: 0,
      failedItems: [],
    })
  })

  it('stores no result when a save is refused', async () => {
    const migrationStorage = new MemoryMigrationStorage()
    const refusingHttpClient: HttpClient = {
      send: () => Promise.resolve({ status: 500, body: {} }),
    }
    const { libraryMigration: migration } = migrationParts(
      withToken(refusingHttpClient, 'destination-token'),
      migrationStorage,
    )

    await expect(migration.run([plannedCategory('albums', 1)], 'fast')).rejects.toThrow(
      /PUT \/me\/library.*500/,
    )

    expect(await migrationStorage.categoryResult('albums')).toBeNull()
  })
})

describe('LibraryMigration in exact order', () => {
  it('saves one liked song per request, 1.1 s apart, and the other categories in batches', async () => {
    const { httpClient, migration } = preparedMigration()

    await migration.run([plannedCategory('likedSongs', 3), plannedCategory('albums', 3)], 'exact')

    const [likedSaves, albumSaves] = [httpClient.requests.slice(0, 3), httpClient.requests.slice(3)]
    expect(likedSaves.map(({ uris }) => uris)).toEqual(
      [2, 1, 0].map((position) => [uri('likedSongs', position)]),
    )
    expect(albumSaves.map(({ uris }) => uris.length)).toEqual([3])
    const [first, second, third] = likedSaves.map(({ sentAt }) => sentAt)
    expect((second ?? 0) - (first ?? 0)).toBeGreaterThanOrEqual(1100)
    expect((third ?? 0) - (second ?? 0)).toBeGreaterThanOrEqual(1100)
  })

  it('does not wait between the batches of the fast order', async () => {
    const { httpClient, migration } = preparedMigration()

    await migration.run([plannedCategory('likedSongs', 81)], 'fast')

    expect(httpClient.requests.map(({ sentAt }) => sentAt)).toEqual([0, 0, 0])
  })
})

describe('LibraryMigration checks', () => {
  it.each<CategoryName>(['podcasts', 'episodes', 'audiobooks'])(
    'checks %s, 40 items at a time, after their last save and before the next category',
    async (name) => {
      const { httpClient, migration } = preparedMigration()

      await migration.run([plannedCategory(name, 41), plannedCategory('albums', 2)], 'fast')

      expect(httpClient.sentCounts()).toEqual([
        `${SAVE} 40`,
        `${SAVE} 1`,
        `${CHECK} 40`,
        `${CHECK} 1`,
        `${SAVE} 2`,
      ])
    },
  )

  it.each<CategoryName>(['likedSongs', 'albums', 'artists', 'followedPlaylists'])(
    'does not check %s',
    async (name) => {
      const { httpClient, migration } = preparedMigration()

      await migration.run([plannedCategory(name, 2)], 'fast')

      expect(httpClient.sentCounts()).toEqual([`${SAVE} 2`])
    },
  )

  it('fails the items that were not saved, in SOURCE order', async () => {
    const unsavedUris = [uri('episodes', 1), uri('episodes', 40)]
    const { migrationStorage, migration } = preparedMigration(unsavedUris)

    await migration.run([plannedCategory('episodes', 42)], 'fast')

    const reason = 'not-available-in-destination-country'
    expect(await migrationStorage.categoryResult('episodes')).toMatchObject({
      status: 'saved',
      savedCount: 40,
      failedItems: [
        { position: 1, reason, item: { uri: unsavedUris[0] } },
        { position: 40, reason, item: { uri: unsavedUris[1] } },
      ],
    })
  })

  it.each([
    ['fewer answers than items', [true]],
    ['an answer that is not yes or no', [true, 'yes']],
    ['no list', { saved: true }],
  ])('refuses a check with %s', async (_problem, body) => {
    const migrationStorage = new MemoryMigrationStorage()
    const httpClient: HttpClient = { send: () => Promise.resolve({ status: 200, body }) }
    const { libraryMigration: migration } = migrationParts(
      withToken(httpClient, 'destination-token'),
      migrationStorage,
    )

    await expect(migration.run([plannedCategory('podcasts', 2)], 'fast')).rejects.toThrow(
      /library check/,
    )

    expect(await migrationStorage.categoryResult('podcasts')).toBeNull()
  })
})

describe('LibraryMigration with a refused item', () => {
  it('fails that item with its status, and saves the others', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration()
    httpClient.refusedUris.add(uri('albums', 1))

    await migration.run([plannedCategory('albums', 3)], 'fast')

    expect(await migrationStorage.categoryResult('albums')).toMatchObject({
      status: 'saved',
      savedCount: 2,
      failedItems: [
        {
          position: 1,
          reason: 'rejected-by-spotify',
          status: 400,
          item: { uri: uri('albums', 1) },
        },
      ],
    })
  })

  it('does not check it, and lists both kinds of failure in SOURCE order', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration([uri('podcasts', 0)])
    httpClient.refusedUris.add(uri('podcasts', 1))

    await migration.run([plannedCategory('podcasts', 3)], 'fast')

    expect(httpClient.sentCounts().at(-1)).toBe(`${CHECK} 2`)
    expect(await migrationStorage.categoryResult('podcasts')).toMatchObject({
      savedCount: 1,
      failedItems: [
        { position: 0, reason: 'not-available-in-destination-country' },
        { position: 1, reason: 'rejected-by-spotify' },
      ],
    })
  })
})

describe('LibraryMigration retrying failed items', () => {
  it('saves and checks only them, and counts them as saved', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration([uri('podcasts', 0)])
    httpClient.refusedUris.add(uri('podcasts', 2))
    const categories = [plannedCategory('podcasts', 4), plannedCategory('albums', 2)]
    await migration.run(categories, 'fast')
    const earlierRequestCount = httpClient.requests.length
    httpClient.refusedUris.clear()
    httpClient.unsavedUris.clear()

    await migration.retryFailedItems(categories, 'fast')

    const failedUris = [uri('podcasts', 2), uri('podcasts', 0)]
    expect(httpClient.requests.slice(earlierRequestCount)).toMatchObject([
      { target: SAVE, uris: failedUris },
      { target: CHECK, uris: failedUris },
    ])
    expect(await migrationStorage.categoryResult('podcasts')).toEqual({
      status: 'saved',
      savedCount: 4,
      failedItems: [],
    })
  })

  it('keeps the items that fail again', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration()
    httpClient.refusedUris.add(uri('albums', 0)).add(uri('albums', 1))
    const categories = [plannedCategory('albums', 3)]
    await migration.run(categories, 'fast')
    httpClient.refusedUris.delete(uri('albums', 0))

    await migration.retryFailedItems(categories, 'fast')

    expect(await migrationStorage.categoryResult('albums')).toMatchObject({
      savedCount: 2,
      failedItems: [{ position: 1, reason: 'rejected-by-spotify' }],
    })
  })

  it('continues a paused retry after the last confirmed save', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration()
    const songUris = [2, 1, 0].map((position) => uri('likedSongs', position))
    songUris.forEach((songUri) => httpClient.refusedUris.add(songUri))
    const categories = [plannedCategory('likedSongs', 3)]
    await migration.run(categories, 'exact')
    httpClient.refusedUris.clear()
    httpClient.forbiddenUris.add(uri('likedSongs', 1))
    const earlierRequestCount = httpClient.requests.length
    await expect(migration.retryFailedItems(categories, 'exact')).rejects.toThrow('403')
    httpClient.forbiddenUris.clear()

    await migration.retryFailedItems(categories, 'exact')

    const [first, second, third] = songUris
    const sentUris = httpClient.requests.slice(earlierRequestCount).flatMap(({ uris }) => uris)
    expect(sentUris).toEqual([first, second, second, third])
    expect(await migrationStorage.categoryResult('likedSongs')).toMatchObject({ savedCount: 3 })
  })

  it('saves failed songs one by one in exact order', async () => {
    const { httpClient, migration } = preparedMigration()
    httpClient.refusedUris.add(uri('likedSongs', 0)).add(uri('likedSongs', 2))
    const categories = [plannedCategory('likedSongs', 3)]
    await migration.run(categories, 'exact')
    httpClient.refusedUris.clear()

    await migration.retryFailedItems(categories, 'exact')

    const [first, second] = httpClient.requests.slice(-2)
    expect([first?.uris, second?.uris]).toEqual([[uri('likedSongs', 2)], [uri('likedSongs', 0)]])
    expect((second?.sentAt ?? 0) - (first?.sentAt ?? 0)).toBeGreaterThanOrEqual(1100)
  })
})

describe('LibraryMigration later runs', () => {
  it('saves only the categories no earlier run has processed', async () => {
    const { httpClient, migrationStorage, migration } = preparedMigration([uri('podcasts', 0)])
    const unavailableCategory = { name: 'audiobooks', status: 'unavailable', entries: [] } as const
    const earlierCategories = [plannedCategory('podcasts', 1), unavailableCategory]
    await migration.run(earlierCategories, 'fast')
    const earlierRequestCount = httpClient.requests.length

    await migration.run([plannedCategory('albums', 1), ...earlierCategories], 'fast')

    expect(httpClient.sentCounts().slice(earlierRequestCount)).toEqual([`${SAVE} 1`])
    expect(await migrationStorage.categoryResult('podcasts')).toMatchObject({ savedCount: 0 })
  })
})
