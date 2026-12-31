import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { EditedPlaylists } from '../src/engine/edited-playlists.ts'
import { LibraryMigration } from '../src/engine/library-migration.ts'
import { Migration } from '../src/engine/migration.ts'
import { PlaylistAddition } from '../src/engine/playlist-addition.ts'
import { PlaylistMigration } from '../src/engine/playlist-migration.ts'
import { Backoff } from '../src/spotify/backoff.ts'
import { DestinationClient } from '../src/spotify/destination-client.ts'
import type { AccountHttpClient } from '../src/spotify/http-client.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'

export function migrationParts(
  httpClient: AccountHttpClient,
  migrationStorage = new MemoryMigrationStorage(),
) {
  const clock = new SimulatedClock()
  const destinationClient = new DestinationClient(httpClient)
  const backoff = new Backoff(new StoredWait(clock, new MemoryJobStorage()), () => 0.5)
  const playlistMigration = new PlaylistMigration(
    destinationClient,
    migrationStorage,
    new PlaylistAddition(destinationClient, migrationStorage, backoff),
  )
  const editedPlaylists = new EditedPlaylists(migrationStorage)
  const libraryMigration = new LibraryMigration(destinationClient, migrationStorage, clock)
  const migration = new Migration(playlistMigration, libraryMigration, editedPlaylists)
  return { migrationStorage, playlistMigration, editedPlaylists, migration }
}
