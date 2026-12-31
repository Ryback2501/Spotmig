import { describe, expect, it } from 'vitest'

import { LibrarySaving } from '../src/engine/library-saving.ts'
import { NOTHING_SAVED } from '../src/engine/saving-progress.ts'
import { type AccountHttpClient, NetworkError } from '../src/spotify/http-client.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { destinationParts } from './destination-parts.ts'

function albumUris(count: number): readonly string[] {
  return Array.from({ length: count }, (_, number) => `spotify:album:${number}`)
}

function preparedSaving(isLost: (requestNumber: number) => boolean = () => false) {
  const sentBatches: (readonly string[])[] = []
  const sentTimes: number[] = []
  const httpClient: AccountHttpClient = {
    send: ({ url }) => {
      sentBatches.push((new URL(url).searchParams.get('uris') ?? '').split(','))
      sentTimes.push(clock.now())
      return isLost(sentBatches.length)
        ? Promise.reject(new NetworkError('the connection dropped'))
        : Promise.resolve({ status: 200, body: null })
    },
  }
  const { clock, destinationWrites } = destinationParts(httpClient)
  const migrationStorage = new MemoryMigrationStorage()
  const saving = new LibrarySaving(destinationWrites, migrationStorage, clock)
  return { saving, migrationStorage, sentBatches, sentTimes }
}

describe('LibrarySaving in batches', () => {
  it('stores how many items are saved after each batch', async () => {
    const { saving, migrationStorage, sentBatches } = preparedSaving(
      (requestNumber) => requestNumber > 2,
    )

    await expect(saving.saveInBatches('albums', albumUris(90))).rejects.toThrow(NetworkError)

    expect(sentBatches.map((batch) => batch.length)).toEqual([40, 40, 10, 10, 10, 10, 10])
    expect(await migrationStorage.savingProgress('albums')).toEqual({
      ...NOTHING_SAVED,
      processedCount: 80,
    })
  })

  it('sends the same batch again after an uncertain save', async () => {
    const uris = albumUris(50)
    const { saving, sentBatches } = preparedSaving((requestNumber) => requestNumber === 1)

    await saving.saveInBatches('albums', uris)

    expect(sentBatches).toEqual([uris.slice(0, 40), uris.slice(0, 40), uris.slice(40)])
  })

  it('continues after the saved items', async () => {
    const uris = albumUris(90)
    const { saving, migrationStorage, sentBatches } = preparedSaving()
    await migrationStorage.saveSavingProgress('albums', { ...NOTHING_SAVED, processedCount: 40 })

    await saving.saveInBatches('albums', uris)

    expect(sentBatches).toEqual([uris.slice(40, 80), uris.slice(80)])
  })
})

describe('LibrarySaving one by one', () => {
  it('continues after the saved items, and keeps them 1.1 s apart', async () => {
    const uris = albumUris(4)
    const { saving, migrationStorage, sentBatches, sentTimes } = preparedSaving()
    await migrationStorage.saveSavingProgress('likedSongs', { ...NOTHING_SAVED, processedCount: 1 })

    await saving.saveOneByOne('likedSongs', uris)

    expect(sentBatches).toEqual(uris.slice(1).map((uri) => [uri]))
    expect(sentTimes).toEqual([1100, 2200, 3300])
    expect(await migrationStorage.savingProgress('likedSongs')).toMatchObject({ processedCount: 4 })
  })
})

describe('LibrarySaving with a refused item', () => {
  function refusingSaving(refusedUris: readonly string[], status = 400) {
    const sentBatches: (readonly string[])[] = []
    const httpClient: AccountHttpClient = {
      send: ({ url }) => {
        const uris = (new URL(url).searchParams.get('uris') ?? '').split(',')
        sentBatches.push(uris)
        const isRefused = uris.some((uri) => refusedUris.includes(uri))
        return Promise.resolve({ status: isRefused ? status : 200, body: null })
      },
    }
    const { clock, destinationWrites } = destinationParts(httpClient)
    const migrationStorage = new MemoryMigrationStorage()
    const saving = new LibrarySaving(destinationWrites, migrationStorage, clock)
    return { saving, migrationStorage, sentBatches }
  }

  it('splits the batch in halves until the item is alone, and saves the rest in order', async () => {
    const uris = albumUris(45)
    const { saving, sentBatches } = refusingSaving(['spotify:album:3'])

    const refusedItems = await saving.saveInBatches('albums', uris)

    expect(refusedItems).toEqual([{ uri: 'spotify:album:3', status: 400 }])
    expect(sentBatches.map((batch) => batch.length)).toEqual([
      40, 20, 10, 5, 3, 2, 1, 1, 5, 10, 20, 5,
    ])
    expect(sentBatches[4]).toEqual(uris.slice(0, 3))
    expect(sentBatches[6]).toEqual(['spotify:album:3'])
  })

  it('goes on with the next song in exact order', async () => {
    const { saving, sentBatches } = refusingSaving(['spotify:album:1'])

    const refusedItems = await saving.saveOneByOne('likedSongs', albumUris(3))

    expect(refusedItems).toEqual([{ uri: 'spotify:album:1', status: 400 }])
    expect(sentBatches).toHaveLength(3)
  })

  it('continues with the halves that were left, and remembers what was refused', async () => {
    const uris = albumUris(10)
    const { saving, migrationStorage, sentBatches } = refusingSaving([])
    const refusedItem = { uri: 'spotify:album:0', status: 400 }
    await migrationStorage.saveSavingProgress('albums', {
      processedCount: 1,
      splitSizes: [2, 3],
      refusedItems: [refusedItem],
    })

    expect(await saving.saveInBatches('albums', uris)).toEqual([refusedItem])

    expect(sentBatches).toEqual([uris.slice(1, 3), uris.slice(3, 6), uris.slice(6)])
  })

  it.each([401, 403])('does not split a batch after a %i', async (status) => {
    const { saving, sentBatches } = refusingSaving(['spotify:album:0'], status)

    await expect(saving.saveInBatches('albums', albumUris(4))).rejects.toThrow(String(status))

    expect(sentBatches).toHaveLength(1)
  })
})
