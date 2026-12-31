import { describe, expect, it } from 'vitest'

import { LibrarySaving } from '../src/engine/library-saving.ts'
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
    expect(await migrationStorage.savedItemCount('albums')).toBe(80)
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
    await migrationStorage.saveSavedItemCount('albums', 40)

    await saving.saveInBatches('albums', uris)

    expect(sentBatches).toEqual([uris.slice(40, 80), uris.slice(80)])
  })
})

describe('LibrarySaving one by one', () => {
  it('continues after the saved items, and keeps them 1.1 s apart', async () => {
    const uris = albumUris(4)
    const { saving, migrationStorage, sentBatches, sentTimes } = preparedSaving()
    await migrationStorage.saveSavedItemCount('likedSongs', 1)

    await saving.saveOneByOne('likedSongs', uris)

    expect(sentBatches).toEqual(uris.slice(1).map((uri) => [uri]))
    expect(sentTimes).toEqual([1100, 2200, 3300])
    expect(await migrationStorage.savedItemCount('likedSongs')).toBe(4)
  })
})
