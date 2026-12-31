import type { CopyVerification } from './copy-verification.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistInsertion } from './playlist-insertion.ts'
import { migratableEntries } from './snapshot-entries.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'

export class PlaylistRetry {
  private readonly migrationStorage: MigrationStorage
  private readonly playlistInsertion: PlaylistInsertion
  private readonly copyVerification: CopyVerification

  constructor(
    migrationStorage: MigrationStorage,
    playlistInsertion: PlaylistInsertion,
    copyVerification: CopyVerification,
  ) {
    this.migrationStorage = migrationStorage
    this.playlistInsertion = playlistInsertion
    this.copyVerification = copyVerification
  }

  async retryablePlaylists(
    playlists: readonly SnapshotPlaylist[],
  ): Promise<readonly PlaylistToCopy[]> {
    const playlistsToCopy = playlists.filter((playlist) => playlist.kind === 'to-copy')
    const areRetryable = await Promise.all(
      playlistsToCopy.map(({ playlist }) => this.hasRefusedEntry(playlist.id)),
    )
    return playlistsToCopy.filter((_playlist, index) => areRetryable[index])
  }

  async run(playlists: readonly SnapshotPlaylist[]): Promise<void> {
    const retryablePlaylists = await this.retryablePlaylists(playlists)
    for (const playlist of retryablePlaylists.toReversed()) {
      await this.retry(playlist)
    }
  }

  private async hasRefusedEntry(sourcePlaylistId: string): Promise<boolean> {
    const verification = await this.migrationStorage.playlistVerification(sourcePlaylistId)
    return (
      verification?.status === 'compared' &&
      verification.failedEntries.some(({ reason }) => reason === 'rejected-by-spotify')
    )
  }

  private async retry({ playlist, entries }: PlaylistToCopy): Promise<void> {
    const destinationPlaylistId = await this.migrationStorage.destinationPlaylistId(playlist.id)
    if (destinationPlaylistId === null) {
      throw new Error(`the playlist "${playlist.name}" has no copy to retry its entries in`)
    }
    const copy = { sourcePlaylistId: playlist.id, destinationPlaylistId }
    const copyEdit = await this.playlistInsertion.insertRefusedEntries(
      copy,
      migratableEntries(entries),
    )
    await this.copyVerification.verify(copy, entries, copyEdit)
  }
}
