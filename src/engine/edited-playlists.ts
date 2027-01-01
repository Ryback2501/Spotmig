import { acceptedEntries } from './addition-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { storedProgress } from './playlist-copy.ts'
import type { UncopiedEntry } from './playlist-verification.ts'
import { inSourceOrder, migratableEntries } from './snapshot-entries.ts'
import { inCopyOrder, type PlaylistToCopy, type SnapshotPlaylist } from './snapshot-playlists.ts'

export type EditChoice = 'skip' | 'fresh-copy'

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
    for (const snapshotPlaylist of inCopyOrder(playlists)) {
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
    const { refusedEntries } = await storedProgress(this.migrationStorage, playlist.id)
    const uncopiedEntries = acceptedEntries(migratableEntries(entries), refusedEntries)
      .slice(verification.expectedCount)
      .map((entry): UncopiedEntry => ({ ...entry, reason: 'edited-in-destination' }))
    const { expectedCount, foundCount, differingEntries = [] } = verification
    await this.migrationStorage.savePlaylistVerification(playlist.id, {
      status: 'left-edited',
      expectedCount,
      foundCount,
      failedEntries: inSourceOrder([...refusedEntries, ...differingEntries, ...uncopiedEntries]),
    })
  }

  copyAgain({ playlist }: PlaylistToCopy): Promise<void> {
    return this.migrationStorage.replacePlaylistCopy(playlist.id)
  }
}
