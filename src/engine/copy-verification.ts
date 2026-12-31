import { type CopyEdit, NOTHING_ADDED } from './addition-progress.ts'
import type { DestinationPlaylists } from './destination-playlists.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistCopy } from './playlist-copy.ts'
import { type PlaylistVerification, playlistVerification } from './playlist-verification.ts'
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
    await this.migrationStorage.savePlaylistVerification(copy.sourcePlaylistId, verification)
  }

  private async comparison(
    { sourcePlaylistId, destinationPlaylistId }: PlaylistCopy,
    entries: readonly PlaylistEntry[],
  ): Promise<PlaylistVerification> {
    const progress = await this.migrationStorage.additionProgress(sourcePlaylistId)
    const { refusedEntries } = progress ?? NOTHING_ADDED
    const foundEntries = await this.destinationPlaylists.entries(destinationPlaylistId)
    return playlistVerification(entries, foundEntries, refusedEntries)
  }
}
