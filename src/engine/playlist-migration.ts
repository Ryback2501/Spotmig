import type { DestinationClient } from '../spotify/destination-client.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { SnapshotPlaylist } from './snapshot-playlists.ts'

export class PlaylistMigration {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage

  constructor(destinationClient: DestinationClient, migrationStorage: MigrationStorage) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
  }

  run(playlists: readonly SnapshotPlaylist[]): Promise<void> {
    const parts = [playlists.length, typeof this.destinationClient, typeof this.migrationStorage]
    return Promise.reject(new Error(`not implemented: migrating ${parts.join(' ')}`))
  }
}
