import { describe, expect, it } from 'vitest'

import { NOTHING_ADDED } from '../src/engine/addition-progress.ts'
import { PlaylistInsertion } from '../src/engine/playlist-insertion.ts'
import type { PlaylistItem } from '../src/engine/snapshot-storage.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { textField } from '../src/spotify/json-fields.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { destinationParts } from './destination-parts.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { type AdditionFate, UncertainHttpClient } from './uncertain-http-client.ts'
import { withToken } from './with-token.ts'

const NAMES = ['a', 'b', 'c', 'd', 'e']

function itemNamed(name: string): PlaylistItem {
  const uri = `spotify:track:${name}`
  return { uri, type: 'track', name, artists: ['The Lanterns'], coverUrl: null }
}

function refusedAt(position: number) {
  const item = itemNamed(NAMES[position] ?? '')
  return { position, reason: 'rejected-by-spotify', status: 400, item } as const
}

async function preparedInsertion(
  refusedPositions: readonly number[],
  additionFates: readonly AdditionFate[] = [],
) {
  const fakeSpotify = new FakeSpotify(sourceWith(playlistOf({ entries: NAMES.map(trackEntry) })))
  const httpClient = new UncertainHttpClient(fakeSpotify, additionFates)
  const { destinationClient, destinationWrites } = destinationParts(
    withToken(httpClient, demoDestination().accessToken),
  )
  const createdPlaylist = await destinationClient.send({
    method: 'POST',
    path: '/me/playlists',
    body: { name: 'Mix' },
  })
  const copiedNames = NAMES.filter((_name, position) => !refusedPositions.includes(position))
  fakeSpotify.editDestination('Mix', () => copiedNames.map(trackEntry))
  const migrationStorage = new MemoryMigrationStorage()
  const progress = {
    ...NOTHING_ADDED,
    confirmedCount: copiedNames.length,
    refusedEntries: refusedPositions.map(refusedAt),
  }
  await migrationStorage.saveAdditionProgress('mix', progress)
  return {
    insertion: new PlaylistInsertion(destinationClient, migrationStorage, destinationWrites),
    copy: { sourcePlaylistId: 'mix', destinationPlaylistId: textField(createdPlaylist, 'id') },
    entries: NAMES.map((name, position) => ({ position, item: itemNamed(name) })),
    fakeSpotify,
    httpClient,
    migrationStorage,
    progress,
  }
}

function namesInCopy(fakeSpotify: FakeSpotify): readonly unknown[] {
  return (fakeSpotify.destinationPlaylists()[0]?.entries ?? []).map(({ item }) => item?.name)
}

describe('PlaylistInsertion', () => {
  it.each([[[2]], [[0]], [[4]], [[1, 2, 4]], [[0, 1, 2, 3, 4]]])(
    'puts the entries refused at %j back in their places',
    async (refusedPositions) => {
      const { insertion, copy, entries, fakeSpotify, httpClient, migrationStorage } =
        await preparedInsertion(refusedPositions)

      expect(await insertion.insertRefusedEntries(copy, entries)).toBeNull()

      expect(namesInCopy(fakeSpotify)).toEqual(NAMES)
      expect(httpClient.additionSizes).toEqual(refusedPositions.map(() => 1))
      expect(await migrationStorage.additionProgress('mix')).toEqual({
        ...NOTHING_ADDED,
        confirmedCount: 5,
      })
    },
  )

  it('keeps an entry that is refused again, and inserts the next one', async () => {
    const { insertion, copy, entries, fakeSpotify, migrationStorage } = await preparedInsertion(
      [1, 3],
      [{ status: 404 }],
    )

    expect(await insertion.insertRefusedEntries(copy, entries)).toBeNull()

    expect(namesInCopy(fakeSpotify)).toEqual(['a', 'c', 'd', 'e'])
    expect(await migrationStorage.additionProgress('mix')).toEqual({
      ...NOTHING_ADDED,
      confirmedCount: 4,
      refusedEntries: [{ ...refusedAt(1), status: 404 }],
    })
  })

  it.each<[string, AdditionFate, number]>([
    ['goes on when it was applied', 'response lost', 1],
    ['sends it again when it was not', 'never sent', 2],
    ['sends it again after a 503', { status: 503 }, 2],
  ])('reads the copy after an uncertain insertion, and %s', async (_result, fate, sentCount) => {
    const { insertion, copy, entries, fakeSpotify, httpClient } = await preparedInsertion(
      [2],
      [fate],
    )

    expect(await insertion.insertRefusedEntries(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toHaveLength(sentCount)
    expect(namesInCopy(fakeSpotify)).toEqual(NAMES)
  })

  it('knows an insertion again when the app closed right after it was applied', async () => {
    const { insertion, copy, entries, fakeSpotify, httpClient } = await preparedInsertion(
      [1, 3],
      ['confirmed', 'interrupted'],
    )
    await expect(insertion.insertRefusedEntries(copy, entries)).rejects.toThrow('the app closed')

    expect(await insertion.insertRefusedEntries(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([1, 1])
    expect(namesInCopy(fakeSpotify)).toEqual(NAMES)
  })

  it('does not take a refused check for a refused entry', async () => {
    const { insertion, copy, entries, fakeSpotify, httpClient } = await preparedInsertion(
      [1, 3],
      ['confirmed', 'response lost'],
    )
    httpClient.statusByReadNumber.set(2, 404)
    await expect(insertion.insertRefusedEntries(copy, entries)).rejects.toThrow(/GET.*404/)

    expect(await insertion.insertRefusedEntries(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([1, 1])
    expect(namesInCopy(fakeSpotify)).toEqual(NAMES)
  })

  it('goes on after an interruption that hid an applied insertion', async () => {
    const { insertion, copy, entries, fakeSpotify, httpClient, migrationStorage, progress } =
      await preparedInsertion([1, 3])
    await migrationStorage.saveAdditionProgress('mix', { ...progress, pendingPosition: 3 })
    fakeSpotify.editDestination('Mix', () => ['a', 'c', 'd', 'e'].map(trackEntry))

    expect(await insertion.insertRefusedEntries(copy, entries)).toBeNull()

    expect(httpClient.additionSizes).toEqual([1])
    expect(namesInCopy(fakeSpotify)).toEqual(NAMES)
  })

  it.each<[string, number | null, readonly string[]]>([
    ['one more entry before it sent anything', null, ['a', 'b', 'c', 'd', 'e']],
    ['one more entry, but not the right one', 2, ['a', 'b', 'd', 'e', 'x']],
    ['an entry less', 2, ['a', 'b', 'd']],
    ['two more entries', 2, ['a', 'b', 'c', 'd', 'e', 'x']],
  ])('inserts nothing when it finds %s', async (_found, pendingPosition, foundNames) => {
    const { insertion, copy, entries, fakeSpotify, httpClient, migrationStorage, progress } =
      await preparedInsertion([2])
    await migrationStorage.saveAdditionProgress('mix', { ...progress, pendingPosition })
    fakeSpotify.editDestination('Mix', () => foundNames.map(trackEntry))

    expect(await insertion.insertRefusedEntries(copy, entries)).toEqual({
      expectedCount: 4,
      foundCount: foundNames.length,
    })

    expect(httpClient.additionSizes).toEqual([])
    expect(namesInCopy(fakeSpotify)).toEqual(foundNames)
  })
})
