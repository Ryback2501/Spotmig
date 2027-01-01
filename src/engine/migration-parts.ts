import type { Clock } from '../spotify/clock.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import { CopyVerification } from './copy-verification.ts'
import type { DestinationPlaylists } from './destination-playlists.ts'
import type { DestinationWrites } from './destination-writes.ts'
import type { EditedPlaylists } from './edited-playlists.ts'
import { FailedItemsRetry } from './failed-items-retry.ts'
import { LibraryMigration } from './library-migration.ts'
import { LibrarySaving } from './library-saving.ts'
import { Migration } from './migration.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { PlaylistAddition } from './playlist-addition.ts'
import { PlaylistCreation } from './playlist-creation.ts'
import { PlaylistInsertion } from './playlist-insertion.ts'
import { PlaylistMigration } from './playlist-migration.ts'
import { PlaylistRetry } from './playlist-retry.ts'

export interface MigrationEngine {
  readonly destinationClient: DestinationClient
  readonly destinationPlaylists: DestinationPlaylists
  readonly destinationWrites: DestinationWrites
  readonly clock: Clock
}

export interface MigrationParts {
  readonly migration: Migration
  readonly failedItemsRetry: FailedItemsRetry
}

export function migrationParts(
  { destinationClient, destinationPlaylists, destinationWrites, clock }: MigrationEngine,
  migrationStorage: MigrationStorage,
  editedPlaylists: EditedPlaylists,
): MigrationParts {
  const copyVerification = new CopyVerification(destinationPlaylists, migrationStorage)
  const playlistMigration = new PlaylistMigration(migrationStorage, copyVerification, {
    playlistCreation: new PlaylistCreation(
      destinationPlaylists,
      migrationStorage,
      destinationWrites,
    ),
    playlistAddition: new PlaylistAddition(destinationClient, migrationStorage, destinationWrites),
  })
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
  return {
    migration,
    failedItemsRetry: new FailedItemsRetry(migration, playlistRetry, libraryMigration),
  }
}
