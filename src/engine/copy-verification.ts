import type { CopyEdit } from './addition-progress.ts'
import type { DestinationPlaylists } from './destination-playlists.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { type PlaylistCopy, storedProgress } from './playlist-copy.ts'
import {
  differingEntriesIn,
  type PlaylistVerification,
  playlistVerification,
} from './playlist-verification.ts'
import type { PlaylistEntry } from './snapshot-storage.ts'

export class CopyVerification {
  private readonly destinationPlaylists: DestinationPlaylists
  private readonly migrationStorage: MigrationStorage

  constructor(destinationPlaylists: DestinationPlaylists, migrationStorage: MigrationStorage) {
    this.destinationPlaylists = destinationPlaylists
    this.migrationStorage = migrationStorage
  }

  async verify(
    copy: PlaylistCopy,
    entries: readonly PlaylistEntry[],
    copyEdit: CopyEdit | null,
  ): Promise<void> {
    const verification: PlaylistVerification =
      copyEdit === null
        ? await this.comparison(copy, entries)
        : { status: 'edited-in-destination', ...copyEdit }
    const differingEntries = differingEntriesIn(
      await this.migrationStorage.playlistVerification(copy.sourcePlaylistId),
    )
    const isEditedSince =
      verification.status === 'edited-in-destination' && differingEntries.length > 0
    await this.migrationStorage.savePlaylistVerification(
      copy.sourcePlaylistId,
      isEditedSince ? { ...verification, differingEntries } : verification,
    )
  }

  private async comparison(
    { sourcePlaylistId, destinationPlaylistId }: PlaylistCopy,
    entries: readonly PlaylistEntry[],
  ): Promise<PlaylistVerification> {
    const { refusedEntries } = await storedProgress(this.migrationStorage, sourcePlaylistId)
    const foundEntries = await this.destinationPlaylists.entries(destinationPlaylistId)
    return playlistVerification(entries, foundEntries, refusedEntries)
  }
}
