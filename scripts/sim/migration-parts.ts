import { CopyVerification } from '../../src/engine/copy-verification.ts'
import type { EditedPlaylists } from '../../src/engine/edited-playlists.ts'
import { FailedItemsRetry } from '../../src/engine/failed-items-retry.ts'
import { LibraryMigration } from '../../src/engine/library-migration.ts'
import { LibrarySaving } from '../../src/engine/library-saving.ts'
import { Migration } from '../../src/engine/migration.ts'
import type { MigrationStorage } from '../../src/engine/migration-storage.ts'
import { PlaylistAddition } from '../../src/engine/playlist-addition.ts'
import { PlaylistCreation } from '../../src/engine/playlist-creation.ts'
import { PlaylistInsertion } from '../../src/engine/playlist-insertion.ts'
import { PlaylistMigration } from '../../src/engine/playlist-migration.ts'
import { PlaylistRetry } from '../../src/engine/playlist-retry.ts'
import type { SimulatedEngine } from './simulated-engine.ts'

export interface MigrationParts {
  readonly migration: Migration
  readonly failedItemsRetry: FailedItemsRetry
}

export function migrationParts(
  { destinationClient, destinationPlaylists, destinationWrites, clock }: SimulatedEngine,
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
