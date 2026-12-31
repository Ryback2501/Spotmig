import { describe, expect, it } from 'vitest'

import { NOTHING_ADDED } from '../src/engine/addition-progress.ts'
import { ChoiceNeededError } from '../src/engine/edited-playlists.ts'
import type { MigrationJob } from '../src/engine/migration.ts'
import type { PlaylistToCopy } from '../src/engine/snapshot-playlists.ts'
import type { PlaylistEntry } from '../src/engine/snapshot-storage.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { migrationParts } from './migration-parts.ts'
import { playlistToCopy, unavailableEntry } from './small-snapshot.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { withToken } from './with-token.ts'

const SONG_NAMES = ['a', 'b', 'c']

function songEntry(name: string, position: number): PlaylistEntry {
  const uri = `spotify:track:${name}`
  const item = { uri, type: 'track', name, artists: ['The Lanterns'], coverUrl: null } as const
  return { position, item, skipReason: null }
}

function preparedJob(...playlistNames: readonly string[]) {
  const songs = SONG_NAMES.map(trackEntry)
  const fakeSpotify = new FakeSpotify(sourceWith(playlistOf({ entries: songs })))
  const playlists = playlistNames.map((name) => playlistToCopy(name, SONG_NAMES.map(songEntry)))
  const job: MigrationJob = {
    playlists,
    categories: [{ name: 'albums', status: 'complete', entries: [] }],
  }
  const httpClient = withToken(fakeSpotify, demoDestination().accessToken)
  return { ...migrationParts(httpClient), fakeSpotify, job, playlists }
}

function copySizes(fakeSpotify: FakeSpotify): readonly (readonly [string, number])[] {
  return fakeSpotify.destinationPlaylists().map(({ name, entries }) => [name, entries.length])
}

describe('Migration with an edited playlist', () => {
  it('asks for a choice once the library is saved too', async () => {
    const { migration, migrationStorage, fakeSpotify, job } = preparedJob('Rock', 'Jazz')
    fakeSpotify.changeBeforeReadBack('Jazz', (entries) => [...entries, trackEntry('x')])

    await expect(migration.run(job, 'fast')).rejects.toThrow(new ChoiceNeededError('Jazz'))

    expect(copySizes(fakeSpotify)).toEqual([
      ['Jazz', 4],
      ['Rock', 3],
    ])
    expect(await migrationStorage.categoryResult('albums')).toMatchObject({ status: 'saved' })
  })

  it('names the first one, in the order of copying, that still waits', async () => {
    const { migration, editedPlaylists, fakeSpotify, job, playlists } = preparedJob('Rock', 'Jazz')
    fakeSpotify.changeBeforeReadBack('Jazz', (entries) => entries.slice(1))
    fakeSpotify.changeBeforeReadBack('Rock', (entries) => entries.slice(1))
    await expect(migration.run(job, 'fast')).rejects.toThrow(new ChoiceNeededError('Jazz'))

    const [firstWaiting, ...laterWaiting] = await editedPlaylists.waitingPlaylists(playlists)
    await editedPlaylists.skip(firstWaiting ?? playlistToCopy('nothing waits', []))

    expect(laterWaiting.map(({ playlist }) => playlist.name)).toEqual(['Rock'])
    await expect(migration.run(job, 'fast')).rejects.toThrow(new ChoiceNeededError('Rock'))
  })

  it('finishes after a skip, and leaves the playlist as it is', async () => {
    const { migration, editedPlaylists, fakeSpotify, job, playlists } = preparedJob('Rock')
    fakeSpotify.changeBeforeReadBack('Rock', (entries) => entries.slice(1))
    await expect(migration.run(job, 'fast')).rejects.toThrow(ChoiceNeededError)

    await Promise.all(playlists.map((playlist) => editedPlaylists.skip(playlist)))
    await migration.run(job, 'fast')

    expect(copySizes(fakeSpotify)).toEqual([['Rock', 2]])
  })

  it('makes a new copy next to the edited one', async () => {
    const { migration, editedPlaylists, migrationStorage, fakeSpotify, job, playlists } =
      preparedJob('Rock')
    fakeSpotify.changeBeforeReadBack('Rock', (entries) => entries.slice(1))
    await expect(migration.run(job, 'fast')).rejects.toThrow(ChoiceNeededError)

    await Promise.all(playlists.map((playlist) => editedPlaylists.copyAgain(playlist)))
    await migration.run(job, 'fast')

    expect(copySizes(fakeSpotify)).toEqual([
      ['Rock', 2],
      ['Rock', 3],
    ])
    expect(await migrationStorage.playlistVerification('Rock')).toMatchObject({ matchCount: 3 })
  })
})

describe('EditedPlaylists', () => {
  const ENTRIES = [songEntry('a', 0), unavailableEntry(1), songEntry('b', 2), songEntry('c', 3)]

  async function skippedPlaylist(expectedCount: number, foundCount: number) {
    const { editedPlaylists, migrationStorage } = preparedJob()
    const playlist: PlaylistToCopy = playlistToCopy('Rock', ENTRIES)
    const status = 'edited-in-destination'
    await migrationStorage.savePlaylistVerification('Rock', { status, expectedCount, foundCount })
    await editedPlaylists.skip(playlist)
    return { playlist, editedPlaylists, migrationStorage }
  }

  it('fails the entries that were not confirmed, at their positions in SOURCE', async () => {
    const { playlist, editedPlaylists, migrationStorage } = await skippedPlaylist(1, 2)

    expect(await migrationStorage.playlistVerification('Rock')).toEqual({
      status: 'left-edited',
      expectedCount: 1,
      foundCount: 2,
      failedEntries: [
        { position: 2, reason: 'edited-in-destination', item: ENTRIES[2]?.item },
        { position: 3, reason: 'edited-in-destination', item: ENTRIES[3]?.item },
      ],
    })
    expect(await editedPlaylists.waitingPlaylists([playlist])).toEqual([])
  })

  it('forgets how much of the edited copy was confirmed when it is copied again', async () => {
    const { editedPlaylists, migrationStorage } = preparedJob()
    await migrationStorage.saveDestinationPlaylistId('Rock', 'edited-copy')
    await migrationStorage.saveAdditionProgress('Rock', {
      ...NOTHING_ADDED,
      confirmedCount: 1,
    })

    await editedPlaylists.copyAgain(playlistToCopy('Rock', ENTRIES))

    expect(await migrationStorage.destinationPlaylistId('Rock')).toBeNull()
    expect(await migrationStorage.additionProgress('Rock')).toBeNull()
  })

  it('keeps a refused entry among the failed ones, with its own reason', async () => {
    const { editedPlaylists, migrationStorage } = preparedJob()
    const song = (position: number) => songEntry(SONG_NAMES[position] ?? '', position).item
    const refusedEntry = { position: 0, reason: 'rejected-by-spotify', status: 400 } as const
    const item = {
      ...(song(0) ?? { uri: '', type: 'track', name: '', artists: [] }),
      coverUrl: null,
    }
    await migrationStorage.saveAdditionProgress('Rock', {
      ...NOTHING_ADDED,
      confirmedCount: 1,
      refusedEntries: [{ ...refusedEntry, item }],
    })
    await migrationStorage.savePlaylistVerification('Rock', {
      status: 'edited-in-destination',
      expectedCount: 1,
      foundCount: 2,
    })

    await editedPlaylists.skip(playlistToCopy('Rock', ENTRIES))

    expect(await migrationStorage.playlistVerification('Rock')).toMatchObject({
      failedEntries: [
        { position: 0, reason: 'rejected-by-spotify', status: 400 },
        { position: 3, reason: 'edited-in-destination' },
      ],
    })
  })

  it('fails no entry when all of them were confirmed', async () => {
    const { migrationStorage } = await skippedPlaylist(3, 4)

    expect(await migrationStorage.playlistVerification('Rock')).toMatchObject({ failedEntries: [] })
  })

  it('waits for no playlist that matches, or that was never copied', async () => {
    const { migration, editedPlaylists, job, playlists } = preparedJob('Rock')
    await migration.run(job, 'fast')

    const neverCopied = playlistToCopy('Jazz', ENTRIES)
    expect(await editedPlaylists.waitingPlaylists([...playlists, neverCopied])).toEqual([])
  })
})
