import type { DestinationPlaylists } from './destination-playlists.ts'
import type { DestinationWrites } from './destination-writes.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { Playlist } from './snapshot-storage.ts'

export class PlaylistCreation {
  private readonly destinationPlaylists: DestinationPlaylists
  private readonly migrationStorage: MigrationStorage
  private readonly destinationWrites: DestinationWrites

  constructor(
    destinationPlaylists: DestinationPlaylists,
    migrationStorage: MigrationStorage,
    destinationWrites: DestinationWrites,
  ) {
    this.destinationPlaylists = destinationPlaylists
    this.migrationStorage = migrationStorage
    this.destinationWrites = destinationWrites
  }

  create({ name }: Playlist): Promise<string> {
    const parts = [this.destinationPlaylists, this.migrationStorage, this.destinationWrites].length
    return Promise.reject(new Error(`not implemented: creating ${name} with ${parts} parts`))
  }
}
