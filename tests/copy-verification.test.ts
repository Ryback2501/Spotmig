import { expect, it } from 'vitest'

import { CopyVerification } from '../src/engine/copy-verification.ts'
import type { DifferingEntry } from '../src/engine/playlist-verification.ts'
import { demoAccount } from '../src/fake/demo-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { destinationParts, destinationPlaylistsOf } from './destination-parts.ts'
import { migratableEntries } from './small-snapshot.ts'

it('keeps the entry that differed when an edited copy is verified again', async () => {
  const [entry] = migratableEntries(1)
  const expectedItem = entry?.item ?? expect.fail('the playlist has no item')
  const differingEntry: DifferingEntry = {
    position: 0,
    reason: 'differs-in-destination',
    expectedItem,
    foundItem: null,
  }
  const copyEdit = { expectedCount: 1, foundCount: 2 }
  const migrationStorage = new MemoryMigrationStorage()
  const verification = {
    status: 'edited-in-destination',
    ...copyEdit,
    differingEntries: [differingEntry],
  } as const
  await migrationStorage.savePlaylistVerification('rock', verification)
  const { destinationClient } = destinationParts(new FakeSpotify(demoAccount()))
  const copyVerification = new CopyVerification(
    destinationPlaylistsOf(destinationClient),
    migrationStorage,
  )
  const copy = { sourcePlaylistId: 'rock', destinationPlaylistId: 'copy' }

  await copyVerification.verify(copy, migratableEntries(1), copyEdit)

  expect(await migrationStorage.playlistVerification('rock')).toEqual(verification)
})
