import { EditedPlaylists } from '../src/engine/edited-playlists.ts'
import { LibraryMigration } from '../src/engine/library-migration.ts'
import { Migration } from '../src/engine/migration.ts'
import { PlaylistAddition } from '../src/engine/playlist-addition.ts'
import { PlaylistMigration } from '../src/engine/playlist-migration.ts'
import type { AccountHttpClient } from '../src/spotify/http-client.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { destinationParts } from './destination-parts.ts'

export function migrationParts(
  httpClient: AccountHttpClient,
  migrationStorage = new MemoryMigrationStorage(),
) {
  const { clock, destinationClient, destinationWrites } = destinationParts(httpClient)
  const playlistMigration = new PlaylistMigration(
    destinationClient,
    migrationStorage,
    new PlaylistAddition(destinationClient, migrationStorage, destinationWrites),
  )
  const editedPlaylists = new EditedPlaylists(migrationStorage)
  const libraryMigration = new LibraryMigration(destinationClient, migrationStorage, clock)
  const migration = new Migration(playlistMigration, libraryMigration, editedPlaylists)
  return { migrationStorage, playlistMigration, editedPlaylists, migration }
}
