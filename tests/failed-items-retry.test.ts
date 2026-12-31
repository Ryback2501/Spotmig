import { describe, expect, it } from 'vitest'

import { ChoiceNeededError } from '../src/engine/edited-playlists.ts'
import type { MigrationJob } from '../src/engine/migration.ts'
import type { PlaylistEntry } from '../src/engine/snapshot-storage.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { migrationParts } from './migration-parts.ts'
import { playlistToCopy } from './small-snapshot.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { withToken } from './with-token.ts'

const SONG_NAMES = ['a', 'b', 'c']
const REFUSED_URI = 'spotify:track:b'

function songEntry(name: string, position: number): PlaylistEntry {
  const uri = `spotify:track:${name}`
  const item = { uri, type: 'track', name, artists: ['The Lanterns'], coverUrl: null } as const
  return { position, item, skipReason: null }
}

async function migratedJob(playlistNames: readonly string[], refusingNames: readonly string[]) {
  const songs = SONG_NAMES.map(trackEntry)
  const fakeSpotify = new FakeSpotify(sourceWith(playlistOf({ entries: songs })))
  for (const name of refusingNames) {
    fakeSpotify.refuseAddition(name, REFUSED_URI)
  }
  const playlists = playlistNames.map((name) => playlistToCopy(name, SONG_NAMES.map(songEntry)))
  const job: MigrationJob = { playlists, categories: [] }
  const parts = migrationParts(withToken(fakeSpotify, demoDestination().accessToken))
  await parts.migration.run(job, 'fast')
  fakeSpotify.acceptRefusedItems()
  return { ...parts, fakeSpotify, job, playlists }
}

function copiedNames(fakeSpotify: FakeSpotify): readonly unknown[] {
  return fakeSpotify
    .destinationPlaylists()
    .map(({ name, entries }) => [name, ...entries.map(({ item }) => item?.name)])
}

describe('FailedItemsRetry', () => {
  it('completes the playlists with a refused entry, and compares them again', async () => {
    const { failedItemsRetry, migrationStorage, fakeSpotify, job } = await migratedJob(
      ['Rock', 'Jazz'],
      ['Rock'],
    )

    const retryableJob = await failedItemsRetry.retryableJob(job)
    await failedItemsRetry.run(job, 'fast')

    expect(retryableJob.playlists.map(({ playlist }) => playlist.name)).toEqual(['Rock'])
    expect(copiedNames(fakeSpotify)).toEqual([
      ['Jazz', 'a', 'b', 'c'],
      ['Rock', 'a', 'b', 'c'],
    ])
    expect(await migrationStorage.playlistVerification('Rock')).toEqual({
      status: 'compared',
      matchCount: 3,
      regionalCount: 0,
      failedEntries: [],
    })
    expect(await failedItemsRetry.retryableJob(job)).toEqual({ playlists: [], categories: [] })
  })

  it('never retries an entry that differs', async () => {
    const { failedItemsRetry, fakeSpotify, job, migration } = await migratedJob([], [])
    const playlists = [playlistToCopy('Rock', SONG_NAMES.map(songEntry))]
    fakeSpotify.changeBeforeReadBack('Rock', (entries) => entries.with(0, trackEntry('x')))
    await migration.run({ ...job, playlists }, 'fast')

    await failedItemsRetry.run({ ...job, playlists }, 'fast')

    expect(await failedItemsRetry.retryableJob({ ...job, playlists })).toMatchObject({
      playlists: [],
    })
    expect(copiedNames(fakeSpotify)).toEqual([['Rock', 'x', 'b', 'c']])
  })

  it('asks for a choice when a copy was edited since, and leaves a skipped one alone', async () => {
    const { failedItemsRetry, editedPlaylists, fakeSpotify, job, playlists } = await migratedJob(
      ['Rock', 'Jazz'],
      ['Rock', 'Jazz'],
    )
    fakeSpotify.editDestination('Jazz', (entries) => [...entries, trackEntry('x')])

    await expect(failedItemsRetry.run(job, 'fast')).rejects.toThrow(new ChoiceNeededError('Jazz'))
    const waitingPlaylists = await editedPlaylists.waitingPlaylists(playlists)
    await Promise.all(waitingPlaylists.map((playlist) => editedPlaylists.skip(playlist)))
    await failedItemsRetry.run(job, 'fast')

    expect(copiedNames(fakeSpotify)).toEqual([
      ['Jazz', 'a', 'c', 'x'],
      ['Rock', 'a', 'b', 'c'],
    ])
  })

  it('still reports an entry that differed when the copy was edited since', async () => {
    const { failedItemsRetry, editedPlaylists, fakeSpotify, job, migration, migrationStorage } =
      await migratedJob([], [])
    const playlists = [playlistToCopy('Rock', SONG_NAMES.map(songEntry))]
    fakeSpotify.refuseAddition('Rock', REFUSED_URI)
    fakeSpotify.changeBeforeReadBack('Rock', (entries) => entries.with(0, trackEntry('x')))
    await migration.run({ ...job, playlists }, 'fast')
    fakeSpotify.editDestination('Rock', (entries) => [...entries, trackEntry('y')])

    await expect(failedItemsRetry.run({ ...job, playlists }, 'fast')).rejects.toThrow(
      ChoiceNeededError,
    )
    await Promise.all(playlists.map((playlist) => editedPlaylists.skip(playlist)))

    expect(await migrationStorage.playlistVerification('Rock')).toMatchObject({
      status: 'left-edited',
      failedEntries: [
        { position: 0, reason: 'differs-in-destination' },
        { position: 1, reason: 'rejected-by-spotify' },
      ],
    })
  })

  it('makes the fresh copy that was chosen for an edited one', async () => {
    const { failedItemsRetry, editedPlaylists, fakeSpotify, job, playlists } = await migratedJob(
      ['Rock'],
      ['Rock'],
    )
    fakeSpotify.editDestination('Rock', () => [])
    await expect(failedItemsRetry.run(job, 'fast')).rejects.toThrow(ChoiceNeededError)

    await Promise.all(playlists.map((playlist) => editedPlaylists.copyAgain(playlist)))
    await failedItemsRetry.run(job, 'fast')

    expect(copiedNames(fakeSpotify)).toEqual([['Rock'], ['Rock', 'a', 'b', 'c']])
  })
})
