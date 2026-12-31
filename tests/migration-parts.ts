import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { CopyVerification } from '../src/engine/copy-verification.ts'
import { EditedPlaylists } from '../src/engine/edited-playlists.ts'
import { FailedItemsRetry } from '../src/engine/failed-items-retry.ts'
import { LibraryMigration } from '../src/engine/library-migration.ts'
import { LibrarySaving } from '../src/engine/library-saving.ts'
import { Migration } from '../src/engine/migration.ts'
import { PlaylistAddition } from '../src/engine/playlist-addition.ts'
import { PlaylistCreation } from '../src/engine/playlist-creation.ts'
import { PlaylistInsertion } from '../src/engine/playlist-insertion.ts'
import { PlaylistMigration } from '../src/engine/playlist-migration.ts'
import { PlaylistRetry } from '../src/engine/playlist-retry.ts'
import type { AccountHttpClient } from '../src/spotify/http-client.ts'
import { UserPause } from '../src/spotify/user-pause.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { destinationParts, destinationPlaylistsOf } from './destination-parts.ts'

export function migrationParts(
  httpClient: AccountHttpClient,
  migrationStorage = new MemoryMigrationStorage(),
  clock = new SimulatedClock(),
) {
  const { destinationClient, destinationWrites } = destinationParts(
    httpClient,
    new UserPause(),
    clock,
  )
  const destinationPlaylists = destinationPlaylistsOf(destinationClient)
  const playlistCreation = new PlaylistCreation(
    destinationPlaylists,
    migrationStorage,
    destinationWrites,
  )
  const playlistAddition = new PlaylistAddition(
    destinationClient,
    migrationStorage,
    destinationWrites,
  )
  const copyVerification = new CopyVerification(destinationPlaylists, migrationStorage)
  const playlistMigration = new PlaylistMigration(migrationStorage, copyVerification, {
    playlistCreation,
    playlistAddition,
  })
  const editedPlaylists = new EditedPlaylists(migrationStorage)
  const libraryMigration = new LibraryMigration(
    destinationClient,
    migrationStorage,
    new LibrarySaving(destinationWrites, migrationStorage, clock),
  )
  const migration = new Migration(playlistMigration, libraryMigration, editedPlaylists)
  const playlistRetry = new PlaylistRetry(
    migrationStorage,
    new PlaylistInsertion(destinationClient, migrationStorage, destinationWrites),
    copyVerification,
  )
  const failedItemsRetry = new FailedItemsRetry(migration, playlistRetry, libraryMigration)
  return {
    migrationStorage,
    playlistMigration,
    libraryMigration,
    editedPlaylists,
    migration,
    failedItemsRetry,
  }
}
