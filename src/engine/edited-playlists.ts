import { acceptedEntries, NOTHING_ADDED } from './addition-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { UncopiedEntry } from './playlist-verification.ts'
import { migratableEntries } from './snapshot-entries.ts'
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

  async waitingPlaylists(
    playlists: readonly SnapshotPlaylist[],
  ): Promise<readonly PlaylistToCopy[]> {
    const waitingPlaylists: PlaylistToCopy[] = []
    for (const snapshotPlaylist of playlists.toReversed()) {
      const verification = await this.migrationStorage.playlistVerification(
        snapshotPlaylist.playlist.id,
      )
      if (snapshotPlaylist.kind === 'to-copy' && verification?.status === 'edited-in-destination') {
        waitingPlaylists.push(snapshotPlaylist)
      }
    }
    return waitingPlaylists
  }

  async skip({ playlist, entries }: PlaylistToCopy): Promise<void> {
    const verification = await this.migrationStorage.playlistVerification(playlist.id)
    if (verification?.status !== 'edited-in-destination') {
      throw new Error(`the playlist "${playlist.name}" does not wait for a choice`)
    }
    const { refusedEntries } =
      (await this.migrationStorage.additionProgress(playlist.id)) ?? NOTHING_ADDED
    const uncopiedEntries = acceptedEntries(migratableEntries(entries), refusedEntries)
      .slice(verification.expectedCount)
      .map((entry): UncopiedEntry => ({ ...entry, reason: 'edited-in-destination' }))
    await this.migrationStorage.savePlaylistVerification(playlist.id, {
      ...verification,
      status: 'left-edited',
      failedEntries: [...refusedEntries, ...uncopiedEntries].toSorted(
        (one, other) => one.position - other.position,
      ),
    })
  }

  copyAgain({ playlist }: PlaylistToCopy): Promise<void> {
    return this.migrationStorage.forgetPlaylistCopy(playlist.id)
  }
}
