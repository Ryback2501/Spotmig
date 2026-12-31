import type { DestinationPlaylists } from './destination-playlists.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistAddition } from './playlist-addition.ts'
import type { PlaylistCreation } from './playlist-creation.ts'
import { type PlaylistVerification, playlistVerification } from './playlist-verification.ts'
import { migratableEntries } from './snapshot-entries.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'

export interface PlaylistWriters {
  readonly playlistCreation: PlaylistCreation
  readonly playlistAddition: PlaylistAddition
}

export class PlaylistMigration {
  private readonly destinationPlaylists: DestinationPlaylists
  private readonly migrationStorage: MigrationStorage
  private readonly playlistWriters: PlaylistWriters

  constructor(
    destinationPlaylists: DestinationPlaylists,
    migrationStorage: MigrationStorage,
    playlistWriters: PlaylistWriters,
  ) {
    this.destinationPlaylists = destinationPlaylists
    this.migrationStorage = migrationStorage
    this.playlistWriters = playlistWriters
  }

  async run(playlists: readonly SnapshotPlaylist[]): Promise<void> {
    const processedIds = await this.migrationStorage.processedPlaylistIds()
    const remainingPlaylists = playlists.filter(
      ({ playlist }) => !processedIds.includes(playlist.id),
    )
    for (const snapshotPlaylist of remainingPlaylists.toReversed()) {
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
    const items = migratableEntries(entries).map(({ item }) => item)
    if (items.length === 0) {
      return
    }
    const copy = { sourcePlaylistId: playlist.id, destinationPlaylistId }
    const copyEdit =
      storedId === null
        ? await playlistAddition.start(copy, items)
        : await playlistAddition.resume(copy, items)
    const verification: PlaylistVerification =
      copyEdit === null
        ? playlistVerification(
            entries,
            await this.destinationPlaylists.entries(destinationPlaylistId),
          )
        : { status: 'edited-in-destination', ...copyEdit }
    await this.migrationStorage.savePlaylistVerification(playlist.id, verification)
  }
}
