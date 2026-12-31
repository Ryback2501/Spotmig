import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'

export class ChoiceNeededError extends Error {
  override readonly name = 'ChoiceNeededError'
  readonly playlistName: string

  constructor(playlistName: string) {
    super(`the edited playlist "${playlistName}" needs a choice`)
    this.playlistName = playlistName
  }
}

export class EditedPlaylists {
  private readonly migrationStorage: MigrationStorage

  constructor(migrationStorage: MigrationStorage) {
    this.migrationStorage = migrationStorage
  }

  waiting(playlists: readonly SnapshotPlaylist[]): Promise<readonly PlaylistToCopy[]> {
    const parts = [this.migrationStorage, playlists].length
    return Promise.reject(new Error(`not implemented: edited playlists with ${parts} parts`))
  }

  async skip(playlist: PlaylistToCopy): Promise<void> {
    await this.waiting([playlist])
  }

  async copyAgain(playlist: PlaylistToCopy): Promise<void> {
    await this.waiting([playlist])
  }
}
