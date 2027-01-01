import type { CopyVerification } from './copy-verification.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistAddition } from './playlist-addition.ts'
import type { PlaylistCreation } from './playlist-creation.ts'
import { migratableEntries } from './snapshot-entries.ts'
import { inCopyOrder, type PlaylistToCopy, type SnapshotPlaylist } from './snapshot-playlists.ts'

export interface PlaylistWriters {
  readonly playlistCreation: PlaylistCreation
  readonly playlistAddition: PlaylistAddition
}

export class PlaylistMigration {
  private readonly migrationStorage: MigrationStorage
  private readonly copyVerification: CopyVerification
  private readonly playlistWriters: PlaylistWriters

  constructor(
    migrationStorage: MigrationStorage,
    copyVerification: CopyVerification,
    playlistWriters: PlaylistWriters,
  ) {
    this.migrationStorage = migrationStorage
    this.copyVerification = copyVerification
    this.playlistWriters = playlistWriters
  }

  async run(playlists: readonly SnapshotPlaylist[]): Promise<void> {
    const processedIds = await this.migrationStorage.processedPlaylistIds()
    const remainingPlaylists = playlists.filter(
      ({ playlist }) => !processedIds.includes(playlist.id),
    )
    for (const snapshotPlaylist of inCopyOrder(remainingPlaylists)) {
      if (snapshotPlaylist.kind === 'to-copy') {
        await this.copy(snapshotPlaylist)
      }
      await this.migrationStorage.markPlaylistProcessed(snapshotPlaylist.playlist.id)
    }
  }

  private async copy({ playlist, entries }: PlaylistToCopy): Promise<void> {
    const { playlistCreation, playlistAddition } = this.playlistWriters
    const storedId = await this.migrationStorage.destinationPlaylistId(playlist.id)
    const destinationPlaylistId = storedId ?? (await playlistCreation.create(playlist))
    const copiedEntries = migratableEntries(entries)
    if (copiedEntries.length === 0) {
      return
    }
    const copy = { sourcePlaylistId: playlist.id, destinationPlaylistId }
    const copyEdit =
      storedId === null
        ? await playlistAddition.start(copy, copiedEntries)
        : await playlistAddition.resume(copy, copiedEntries)
    await this.copyVerification.verify(copy, entries, copyEdit)
  }
}
