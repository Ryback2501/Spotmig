import { describe, expect, it } from 'vitest'

import { NOTHING_ADDED } from '../src/engine/addition-progress.ts'
import { PlaylistAddition } from '../src/engine/playlist-addition.ts'
import type { PlaylistItem } from '../src/engine/snapshot-storage.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import type { FakeEntry } from '../src/fake/fake-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { NetworkError } from '../src/spotify/http-client.ts'
import { textField } from '../src/spotify/json-fields.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { destinationParts } from './destination-parts.ts'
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
  const { clock, destinationClient, destinationWrites } = destinationParts(
    withToken(httpClient, demoDestination().accessToken),
  )
  const migrationStorage = new MemoryMigrationStorage()
  const createdPlaylist = await destinationClient.send({
    method: 'POST',
    path: '/me/playlists',
    body: { name: 'Mix' },
  })
  return {
    addition: new PlaylistAddition(destinationClient, migrationStorage, destinationWrites),
    copy: { sourcePlaylistId: 'mix', destinationPlaylistId: textField(createdPlaylist, 'id') },
    entries: names.map((name, position) => ({ position, item: itemNamed(name) })),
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
    const { addition, copy, entries, httpClient, fakeSpotify, migrationStorage } =
      await preparedAddition(names)

    expect(await addition.start(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([100, 100, 1])
    expect(httpClient.readUrls).toEqual([])
    expect(copiedNames(fakeSpotify)).toEqual(names)
    expect(await migrationStorage.additionProgress('mix')).toEqual({
      ...NOTHING_ADDED,
      confirmedCount: 201,
    })
  })

  it('has stored the intended batch and the confirmed count when an add is refused', async () => {
    const { addition, copy, entries, httpClient, migrationStorage } = await preparedAddition(
      songNames(102),
      ['confirmed', { status: 403 }],
    )

    await expect(addition.start(copy, entries)).rejects.toThrow(/POST.*403/)

    expect(httpClient.additionSizes).toEqual([100, 2])
    expect(httpClient.readUrls).toEqual([])
    expect(await migrationStorage.additionProgress('mix')).toEqual({
      ...NOTHING_ADDED,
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
    const { addition, copy, entries, httpClient, fakeSpotify } = await preparedAddition(names, [
      'confirmed',
      fate,
    ])

    expect(await addition.start(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual(expectedSizes)
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })

  it('waits before it reads the total, from the first unconfirmed item on', async () => {
    const { addition, copy, entries, httpClient, clock } = await preparedAddition(songNames(102), [
      'confirmed',
      'response lost',
    ])

    await addition.start(copy, entries)

    expect(clock.now()).toBe(500)
    expect(httpClient.readUrls).toEqual([expect.stringMatching(/offset=100&.*fields=total/)])
  })

  it('gives up after sending the same batch 5 times, and counts again on resume', async () => {
    const names = songNames(3)
    const { addition, copy, entries, httpClient, fakeSpotify, clock } = await preparedAddition(
      names,
      Array<AdditionFate>(9).fill('never sent'),
    )

    await expect(addition.start(copy, entries)).rejects.toThrow(NetworkError)
    const firstAdditionSizes = [...httpClient.additionSizes]
    const pausedAt = clock.now()
    const edit = await addition.resume(copy, entries)

    expect(firstAdditionSizes).toEqual([3, 3, 3, 3, 3])
    expect(pausedAt).toBe(500 + 1000 + 2000 + 4000)
    expect(edit).toBeNull()
    expect(httpClient.additionSizes).toHaveLength(10)
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })

  it('counts the attempts again when a part of the batch was applied', async () => {
    const names = songNames(3)
    const { addition, copy, entries, httpClient, fakeSpotify } = await preparedAddition(names, [
      ...Array<AdditionFate>(3).fill('never sent'),
      { appliedCount: 1 },
      ...Array<AdditionFate>(4).fill('never sent'),
    ])

    expect(await addition.start(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([3, 3, 3, 3, 2, 2, 2, 2, 2])
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })
})

describe('PlaylistAddition resuming a copy', () => {
  const NAMES = ['a', 'b', 'c', 'd', 'e']
  const PROGRESS = { ...NOTHING_ADDED, confirmedCount: 2, pendingUris: ['c', 'd'].map(uriOf) }

  it.each<[string, readonly FakeEntry[], readonly number[]]>([
    ['nothing more', [], [2, 1]],
    ['the start of the batch', [trackEntry('c')], [1, 1]],
    ['another regional version of its start', [regionalEntry('c')], [1, 1]],
    ['the whole batch', [trackEntry('c'), trackEntry('d')], [1]],
  ])('continues from what it finds: %s', async (_found, foundEntries, expectedSizes) => {
    const { addition, copy, entries, httpClient, fakeSpotify, migrationStorage } =
      await preparedAddition(NAMES)
    await migrationStorage.saveAdditionProgress('mix', PROGRESS)
    const copiedEntries = [trackEntry('a'), trackEntry('b'), ...foundEntries]
    fakeSpotify.editDestination('Mix', () => copiedEntries)

    expect(await addition.resume(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual(expectedSizes)
    expect(copiedNames(fakeSpotify)).toEqual(NAMES)
  })

  it.each<[string, readonly string[]]>([
    ['another item after the confirmed ones', ['a', 'b', 'x']],
    ['an item missing', ['a']],
    ['more than the whole batch', ['a', 'b', 'c', 'd', 'x']],
  ])('adds nothing when it finds %s', async (_found, foundNames) => {
    const { addition, copy, entries, httpClient, fakeSpotify, migrationStorage } =
      await preparedAddition(NAMES)
    await migrationStorage.saveAdditionProgress('mix', PROGRESS)
    fakeSpotify.editDestination('Mix', () => foundNames.map(trackEntry))

    expect(await addition.resume(copy, entries)).toEqual({
      expectedCount: 2,
      foundCount: foundNames.length,
    })

    expect(httpClient.additionSizes).toEqual([])
    expect(copiedNames(fakeSpotify)).toEqual(foundNames)
  })

  it('starts from the first item when no batch was stored', async () => {
    const { addition, copy, entries, httpClient, fakeSpotify } = await preparedAddition(NAMES)

    expect(await addition.resume(copy, entries)).toBeNull()

    expect(httpClient.readUrls).toHaveLength(1)
    expect(copiedNames(fakeSpotify)).toEqual(NAMES)
  })

  it('finds an edit even when every item was confirmed', async () => {
    const { addition, copy, entries, fakeSpotify, migrationStorage } = await preparedAddition(NAMES)
    await migrationStorage.saveAdditionProgress('mix', { ...NOTHING_ADDED, confirmedCount: 5 })
    fakeSpotify.editDestination('Mix', () => [...NAMES, 'x'].map(trackEntry))

    expect(await addition.resume(copy, entries)).toEqual({ expectedCount: 5, foundCount: 6 })
  })
})

describe('PlaylistAddition with a refused item', () => {
  const REFUSED = { reason: 'rejected-by-spotify', status: 400 } as const

  it('splits the batch in halves until the item is alone, and adds the rest in order', async () => {
    const names = songNames(120)
    const { addition, copy, entries, httpClient, fakeSpotify, migrationStorage } =
      await preparedAddition(names)
    fakeSpotify.refuseAddition('Mix', uriOf('song 57'))

    expect(await addition.start(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([
      100, 50, 50, 25, 13, 7, 6, 3, 2, 1, 1, 1, 3, 12, 25, 20,
    ])
    expect(copiedNames(fakeSpotify)).toEqual(names.toSpliced(57, 1))
    expect(await migrationStorage.additionProgress('mix')).toEqual({
      ...NOTHING_ADDED,
      confirmedCount: 119,
      refusedEntries: [{ ...REFUSED, position: 57, item: itemNamed('song 57') }],
    })
  })

  it('isolates every refused item, wherever it is', async () => {
    const names = ['x', 'a', 'x', 'x', 'b', 'c', 'x']
    const { addition, copy, entries, fakeSpotify, migrationStorage } = await preparedAddition(names)
    fakeSpotify.refuseAddition('Mix', uriOf('x'))

    expect(await addition.start(copy, entries)).toBeNull()

    expect(copiedNames(fakeSpotify)).toEqual(['a', 'b', 'c'])
    expect(await migrationStorage.additionProgress('mix')).toMatchObject({
      confirmedCount: 3,
      refusedEntries: [{ position: 0 }, { position: 2 }, { position: 3 }, { position: 6 }],
    })
  })

  it('ends with an empty copy when every item is refused', async () => {
    const { addition, copy, entries, fakeSpotify, migrationStorage } = await preparedAddition([
      'x',
      'x',
    ])
    fakeSpotify.refuseAddition('Mix', uriOf('x'))

    expect(await addition.start(copy, entries)).toBeNull()

    expect(copiedNames(fakeSpotify)).toEqual([])
    expect(await migrationStorage.additionProgress('mix')).toMatchObject({
      confirmedCount: 0,
      refusedEntries: [{ position: 0 }, { position: 1 }],
    })
  })

  it.each([400, 404, 413])('keeps the status of a %i', async (status) => {
    const { addition, copy, entries, migrationStorage } = await preparedAddition(
      ['a'],
      [{ status }],
    )

    expect(await addition.start(copy, entries)).toBeNull()

    expect(await migrationStorage.additionProgress('mix')).toMatchObject({
      refusedEntries: [{ position: 0, status }],
    })
  })

  it.each([401, 403])('does not split a batch after a %i', async (status) => {
    const { addition, copy, entries, httpClient } = await preparedAddition(songNames(4), [
      { status },
    ])

    await expect(addition.start(copy, entries)).rejects.toThrow(String(status))

    expect(httpClient.additionSizes).toEqual([4])
  })

  it('finds out what an uncertain half did, like any other batch', async () => {
    const names = songNames(8)
    const { addition, copy, entries, httpClient, fakeSpotify } = await preparedAddition(names, [
      { status: 400 },
      { appliedCount: 1 },
      'confirmed',
      'response lost',
    ])

    expect(await addition.start(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([8, 4, 3, 4])
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })

  it('sends nothing twice when the check of an uncertain batch is refused', async () => {
    const names = songNames(4)
    const { addition, copy, entries, httpClient, fakeSpotify } = await preparedAddition(names, [
      'response lost',
    ])
    httpClient.statusByReadNumber.set(1, 404)

    await expect(addition.start(copy, entries)).rejects.toThrow(/GET.*404/)
    expect(await addition.resume(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([4])
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })

  it('continues with the halves that were left when it is resumed', async () => {
    const names = songNames(110)
    const { addition, copy, entries, httpClient, fakeSpotify } = await preparedAddition(names, [
      { status: 400 },
      { status: 400 },
      { status: 403 },
    ])
    await expect(addition.start(copy, entries)).rejects.toThrow('403')

    expect(await addition.resume(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([100, 50, 25, 25, 25, 50, 10])
    expect(copiedNames(fakeSpotify)).toEqual(names)
  })

  it('counts from the copied entries when it is resumed after a refused one', async () => {
    const names = songNames(6)
    const { addition, copy, entries, fakeSpotify, migrationStorage } = await preparedAddition(names)
    const refusedEntry = { ...REFUSED, position: 1, item: itemNamed('song 1') }
    await migrationStorage.saveAdditionProgress('mix', {
      ...NOTHING_ADDED,
      confirmedCount: 2,
      pendingUris: ['song 3', 'song 4'].map(uriOf),
      splitSizes: [1],
      refusedEntries: [refusedEntry],
    })
    fakeSpotify.editDestination('Mix', () => ['song 0', 'song 2', 'song 3'].map(trackEntry))

    expect(await addition.resume(copy, entries)).toBeNull()

    expect(copiedNames(fakeSpotify)).toEqual(names.toSpliced(1, 1))
  })
})
