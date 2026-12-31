import { describe, expect, it } from 'vitest'

import { PlaylistCreation } from '../src/engine/playlist-creation.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import type { FakePlaylist } from '../src/fake/fake-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../src/spotify/http-client.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { destinationParts, destinationPlaylistsOf } from './destination-parts.ts'
import { playlistNamed } from './small-snapshot.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { withToken } from './with-token.ts'

type CreationFate = 'confirmed' | 'response lost' | 'never sent' | 'refused'

const ROCK = playlistNamed('Rock', 'rock-in-source')
const OWNER = { id: 'destination', display_name: 'Destination' }

class CreationHttpClient implements HttpClient {
  readonly sentLines: string[] = []
  private readonly fakeSpotify: FakeSpotify
  private readonly fates: CreationFate[]

  constructor(fakeSpotify: FakeSpotify, fates: readonly CreationFate[]) {
    this.fakeSpotify = fakeSpotify
    this.fates = [...fates]
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    this.sentLines.push(`${request.method} ${new URL(request.url).pathname.slice(3)}`)
    const fate = request.method === 'POST' ? (this.fates.shift() ?? 'confirmed') : 'confirmed'
    if (fate === 'never sent') {
      throw new NetworkError('the connection dropped')
    }
    if (fate === 'refused') {
      return { status: 403, body: {} }
    }
    const response = await this.fakeSpotify.send(request)
    if (fate === 'response lost') {
      throw new NetworkError('the connection dropped')
    }
    return response
  }
}

function emptyRock(changes: Partial<FakePlaylist> = {}): FakePlaylist {
  return playlistOf({ id: 'candidate', name: 'Rock', owner: OWNER, ...changes })
}

function preparedCreation(
  fates: readonly CreationFate[] = [],
  playlists: readonly FakePlaylist[] = [],
) {
  const destination = { ...demoDestination(), playlists }
  const fakeSpotify = new FakeSpotify(sourceWith(), destination)
  const httpClient = new CreationHttpClient(fakeSpotify, fates)
  const accountHttpClient = withToken(httpClient, destination.accessToken)
  const { destinationClient, destinationWrites } = destinationParts(accountHttpClient)
  const destinationPlaylists = destinationPlaylistsOf(destinationClient)
  const migrationStorage = new MemoryMigrationStorage()
  const creation = new PlaylistCreation(destinationPlaylists, migrationStorage, destinationWrites)
  return { creation, migrationStorage, fakeSpotify, httpClient }
}

const LIST = 'GET /me/playlists'
const CREATE = 'POST /me/playlists'

describe('PlaylistCreation', () => {
  it('reads the existing playlists, creates the copy, and stores its id', async () => {
    const { creation, migrationStorage, httpClient } = preparedCreation()

    const copyId = await creation.create(ROCK)

    expect(copyId).toBe('destination-1')
    expect(await migrationStorage.destinationPlaylistId('rock-in-source')).toBe('destination-1')
    expect(httpClient.sentLines).toEqual([LIST, CREATE])
  })

  it('adopts the empty playlist that a lost creation made', async () => {
    const { creation, migrationStorage, fakeSpotify, httpClient } = preparedCreation([
      'response lost',
    ])

    const copyId = await creation.create(ROCK)

    expect(copyId).toBe('destination-1')
    expect(await migrationStorage.destinationPlaylistId('rock-in-source')).toBe('destination-1')
    expect(httpClient.sentLines).toEqual([LIST, CREATE, LIST])
    expect(fakeSpotify.destinationPlaylists()).toHaveLength(1)
  })

  it('creates it again when the creation never arrived', async () => {
    const { creation, fakeSpotify, httpClient } = preparedCreation(['never sent'])

    await creation.create(ROCK)

    expect(httpClient.sentLines).toEqual([LIST, CREATE, LIST, CREATE])
    expect(fakeSpotify.destinationPlaylists()).toHaveLength(1)
  })

  it('finds the playlist on a later page', async () => {
    const others = Array.from({ length: 50 }, (_, number) =>
      emptyRock({ id: `other-${number}`, name: `Other ${number}` }),
    )
    const { creation } = preparedCreation(['response lost'], others)

    expect(await creation.create(ROCK)).toBe('destination-51')
  })
})

describe('PlaylistCreation after an interruption', () => {
  it('adopts the playlist it had started to create, and creates nothing', async () => {
    const { creation, migrationStorage, httpClient } = preparedCreation([], [emptyRock()])
    await migrationStorage.saveExistingPlaylistIds([])
    await migrationStorage.startPlaylistCreation('rock-in-source')

    expect(await creation.create(ROCK)).toBe('candidate')

    expect(httpClient.sentLines).toEqual([LIST])
  })

  it.each<[string, Partial<FakePlaylist>]>([
    ['has entries', { entries: [trackEntry('a')] }],
    ['belongs to somebody else', { owner: { id: 'friend', display_name: 'Friend' } }],
    ['has another name', { name: 'rock' }],
  ])('does not adopt a playlist that %s', async (_reason, changes) => {
    const { creation, migrationStorage } = preparedCreation([], [emptyRock(changes)])
    await migrationStorage.saveExistingPlaylistIds([])
    await migrationStorage.startPlaylistCreation('rock-in-source')

    expect(await creation.create(ROCK)).toBe('destination-2')
  })

  it('does not adopt a playlist made after its creation was refused', async () => {
    const { creation, fakeSpotify, httpClient } = preparedCreation(['refused'])
    await expect(creation.create(ROCK)).rejects.toThrow(/403/)
    fakeSpotify.createDestinationPlaylist('Rock')

    expect(await creation.create(ROCK)).toBe('destination-2')

    expect(httpClient.sentLines).toEqual([LIST, CREATE, CREATE])
  })

  it('still looks for the playlist when all 5 creations were uncertain', async () => {
    const { creation, httpClient } = preparedCreation([
      ...Array<CreationFate>(4).fill('never sent'),
      'response lost',
    ])
    await expect(creation.create(ROCK)).rejects.toThrow(NetworkError)
    httpClient.sentLines.length = 0

    expect(await creation.create(ROCK)).toBe('destination-1')

    expect(httpClient.sentLines).toEqual([LIST])
  })

  it('does not adopt a playlist that existed before the import', async () => {
    const { creation, migrationStorage } = preparedCreation([], [emptyRock()])
    await migrationStorage.saveExistingPlaylistIds(['candidate'])
    await migrationStorage.startPlaylistCreation('rock-in-source')

    expect(await creation.create(ROCK)).toBe('destination-2')
  })

  it('does not adopt the copy of another playlist with the same name', async () => {
    const { creation, migrationStorage } = preparedCreation([], [emptyRock()])
    await migrationStorage.saveExistingPlaylistIds([])
    await migrationStorage.saveDestinationPlaylistId('other-rock', 'candidate')
    await migrationStorage.startPlaylistCreation('rock-in-source')

    expect(await creation.create(ROCK)).toBe('destination-2')
  })

  it('looks for no lost playlist before it creates a fresh copy', async () => {
    const { creation, migrationStorage, httpClient } = preparedCreation()
    await creation.create(ROCK)
    await migrationStorage.replacePlaylistCopy('rock-in-source')

    await creation.create(ROCK)

    expect(httpClient.sentLines).toEqual([LIST, CREATE, CREATE])
  })

  it('does not adopt an earlier copy that somebody emptied, for a fresh copy', async () => {
    const { creation, migrationStorage } = preparedCreation(['never sent'], [emptyRock()])
    await migrationStorage.saveExistingPlaylistIds([])
    await migrationStorage.saveDestinationPlaylistId('rock-in-source', 'candidate')
    await migrationStorage.replacePlaylistCopy('rock-in-source')

    expect(await creation.create(ROCK)).toBe('destination-2')
  })
})
