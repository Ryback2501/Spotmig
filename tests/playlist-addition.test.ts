import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { PlaylistAddition } from '../src/engine/playlist-addition.ts'
import type { PlaylistItem } from '../src/engine/snapshot-storage.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import type { FakeEntry } from '../src/fake/fake-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { Backoff } from '../src/spotify/backoff.ts'
import { DestinationClient } from '../src/spotify/destination-client.ts'
import { NetworkError } from '../src/spotify/http-client.ts'
import { textField } from '../src/spotify/json-fields.ts'
import { RetryingHttpClient } from '../src/spotify/retrying-http-client.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { type AdditionFate, UncertainHttpClient } from './uncertain-http-client.ts'
import { withToken } from './with-token.ts'

function songNames(count: number): readonly string[] {
  return Array.from({ length: count }, (_, position) => `song ${position}`)
}

function itemNamed(name: string): PlaylistItem {
  const uri = `spotify:track:${name}`
  return { uri, type: 'track', name, artists: ['The Lanterns'], coverUrl: null }
}

function uriOf(name: string): string {
  return itemNamed(name).uri
}

function regionalEntry(name: string): FakeEntry {
  const entry = trackEntry(name)
  return entry.item === null
    ? entry
    : { ...entry, item: { ...entry.item, uri: `${entry.item.uri}-regional` } }
}

async function preparedAddition(
  names: readonly string[],
  additionFates: readonly AdditionFate[] = [],
) {
  const fakeSpotify = new FakeSpotify(sourceWith(playlistOf({ entries: names.map(trackEntry) })))
  const httpClient = new UncertainHttpClient(fakeSpotify, additionFates)
  const clock = new SimulatedClock()
  const storedWait = new StoredWait(clock, new MemoryJobStorage())
  const accountHttpClient = withToken(httpClient, demoDestination().accessToken)
  const destinationClient = new DestinationClient(
    new RetryingHttpClient(accountHttpClient, storedWait, () => 0.5),
  )
  const migrationStorage = new MemoryMigrationStorage()
  const createdPlaylist = await destinationClient.send({
    method: 'POST',
    path: '/me/playlists',
    body: { name: 'Mix' },
  })
  return {
    addition: new PlaylistAddition(
      destinationClient,
      migrationStorage,
      new Backoff(storedWait, () => 0.5),
    ),
    copy: { sourcePlaylistId: 'mix', destinationPlaylistId: textField(createdPlaylist, 'id') },
    items: names.map(itemNamed),
    clock,
    httpClient,
    fakeSpotify,
    migrationStorage,
  }
}

function copiedNames(fakeSpotify: FakeSpotify): readonly unknown[] {
  return (fakeSpotify.destinationPlaylists()[0]?.entries ?? []).map(({ item }) => item?.name)
}

describe('PlaylistAddition with certain writes', () => {
  it('adds up to 100 items at a time, and reads nothing', async () => {
    const names = songNames(201)
    const { addition, copy, items, httpClient, fakeSpotify, migrationStorage } =
      await preparedAddition(names)

    expect(await addition.start(copy, items)).toBeNull()

    expect(httpClient.additionSizes).toEqual([100, 100, 1])
    expect(httpClient.readUrls).toEqual([])
    expect(copiedNames(fakeSpotify)).toEqual(names)
    expect(await migrationStorage.additionProgress('mix')).toEqual({
      confirmedCount: 201,
      pendingUris: [],
    })
  })

  it('has stored the intended batch and the confirmed count when an add is refused', async () => {
    const { addition, copy, items, httpClient, migrationStorage } = await preparedAddition(
      songNames(102),
      ['confirmed', { status: 403 }],
    )

    await expect(addition.start(copy, items)).rejects.toThrow(/POST.*403/)

    expect(httpClient.additionSizes).toEqual([100, 2])
    expect(httpClient.readUrls).toEqual([])
    expect(await migrationStorage.additionProgress('mix')).toEqual({
      confirmedCount: 100,
      pendingUris: [uriOf('song 100'), uriOf('song 101')],
    })
  })
})

describe('PlaylistAddition after an uncertain write', () => {
  it.each<[string, AdditionFate, readonly number[]]>([
    ['moves on when the batch was applied', 'response lost', [100, 100, 2]],
    ['sends the batch again when nothing was applied', 'never sent', [100, 100, 100, 2]],
    ['sends the batch again after a 503', { status: 503 }, [100, 100, 100, 2]],
    ['sends only the rest when a part was applied', { appliedCount: 30 }, [100, 100, 70, 2]],
  ])('%s', async (_result, fate, expectedSizes) => {
    const names = songNames(202)
    const { addition, copy, items, httpClient, fakeSpotify } = await preparedAddition(names, [
      'confirmed',
      fate,
    ])

    expect(await addition.start(copy, items)).toBeNull()

    expect(httpClient.additionSizes).toEqual(expectedSizes)
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })

  it('waits before it reads the total, from the first unconfirmed item on', async () => {
    const { addition, copy, items, httpClient, clock } = await preparedAddition(songNames(102), [
      'confirmed',
      'response lost',
    ])

    await addition.start(copy, items)

    expect(clock.now()).toBe(500)
    expect(httpClient.readUrls).toEqual([expect.stringMatching(/offset=100&.*fields=total/)])
  })

  it('gives up after sending the same batch 5 times, and counts again on resume', async () => {
    const names = songNames(3)
    const { addition, copy, items, httpClient, fakeSpotify, clock } = await preparedAddition(
      names,
      Array<AdditionFate>(9).fill('never sent'),
    )

    await expect(addition.start(copy, items)).rejects.toThrow(NetworkError)
    const firstAdditionSizes = [...httpClient.additionSizes]
    const pausedAt = clock.now()
    const edit = await addition.resume(copy, items)

    expect(firstAdditionSizes).toEqual([3, 3, 3, 3, 3])
    expect(pausedAt).toBe(500 + 1000 + 2000 + 4000)
    expect(edit).toBeNull()
    expect(httpClient.additionSizes).toHaveLength(10)
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })

  it('counts the attempts again when a part of the batch was applied', async () => {
    const names = songNames(3)
    const { addition, copy, items, httpClient, fakeSpotify } = await preparedAddition(names, [
      ...Array<AdditionFate>(3).fill('never sent'),
      { appliedCount: 1 },
      ...Array<AdditionFate>(4).fill('never sent'),
    ])

    expect(await addition.start(copy, items)).toBeNull()

    expect(httpClient.additionSizes).toEqual([3, 3, 3, 3, 2, 2, 2, 2, 2])
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })
})

describe('PlaylistAddition resuming a copy', () => {
  const NAMES = ['a', 'b', 'c', 'd', 'e']
  const PROGRESS = { confirmedCount: 2, pendingUris: ['c', 'd'].map(uriOf) }

  it.each<[string, readonly FakeEntry[], readonly number[]]>([
    ['nothing more', [], [2, 1]],
    ['the start of the batch', [trackEntry('c')], [1, 1]],
    ['another regional version of its start', [regionalEntry('c')], [1, 1]],
    ['the whole batch', [trackEntry('c'), trackEntry('d')], [1]],
  ])('continues from what it finds: %s', async (_found, foundEntries, expectedSizes) => {
    const { addition, copy, items, httpClient, fakeSpotify, migrationStorage } =
      await preparedAddition(NAMES)
    await migrationStorage.saveAdditionProgress('mix', PROGRESS)
    const entries = [trackEntry('a'), trackEntry('b'), ...foundEntries]
    fakeSpotify.editDestination('Mix', () => entries)

    expect(await addition.resume(copy, items)).toBeNull()

    expect(httpClient.additionSizes).toEqual(expectedSizes)
    expect(copiedNames(fakeSpotify)).toEqual(NAMES)
  })

  it.each<[string, readonly string[]]>([
    ['another item after the confirmed ones', ['a', 'b', 'x']],
    ['an item missing', ['a']],
    ['more than the whole batch', ['a', 'b', 'c', 'd', 'x']],
  ])('adds nothing when it finds %s', async (_found, foundNames) => {
    const { addition, copy, items, httpClient, fakeSpotify, migrationStorage } =
      await preparedAddition(NAMES)
    await migrationStorage.saveAdditionProgress('mix', PROGRESS)
    fakeSpotify.editDestination('Mix', () => foundNames.map(trackEntry))

    expect(await addition.resume(copy, items)).toEqual({
      expectedCount: 2,
      foundCount: foundNames.length,
    })

    expect(httpClient.additionSizes).toEqual([])
    expect(copiedNames(fakeSpotify)).toEqual(foundNames)
  })

  it('starts from the first item when no batch was stored', async () => {
    const { addition, copy, items, httpClient, fakeSpotify } = await preparedAddition(NAMES)

    expect(await addition.resume(copy, items)).toBeNull()

    expect(httpClient.readUrls).toHaveLength(1)
    expect(copiedNames(fakeSpotify)).toEqual(NAMES)
  })

  it('finds an edit even when every item was confirmed', async () => {
    const { addition, copy, items, fakeSpotify, migrationStorage } = await preparedAddition(NAMES)
    await migrationStorage.saveAdditionProgress('mix', { confirmedCount: 5, pendingUris: [] })
    fakeSpotify.editDestination('Mix', () => [...NAMES, 'x'].map(trackEntry))

    expect(await addition.resume(copy, items)).toEqual({ expectedCount: 5, foundCount: 6 })
  })
})
