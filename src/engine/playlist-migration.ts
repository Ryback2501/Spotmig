import type { DestinationClient } from '../spotify/destination-client.ts'
import { textField } from '../spotify/json-fields.ts'
import { ADDED_ENTRIES_LIMIT, additionRequest, creationRequest } from './destination-requests.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { playlistPageRequest } from './playlist-requests.ts'
import { playlistPage } from './playlist-responses.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'
import type { PlaylistEntry } from './snapshot-storage.ts'

function migratableUris(entries: readonly PlaylistEntry[]): readonly string[] {
  return entries.flatMap(({ item, skipReason }) =>
    item === null || skipReason !== null ? [] : [item.uri],
  )
}

export class PlaylistMigration {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage

  constructor(destinationClient: DestinationClient, migrationStorage: MigrationStorage) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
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
    await this.storeExistingPlaylistIds()
    const createdPlaylist = await this.destinationClient.send(creationRequest(playlist))
    const destinationPlaylistId = textField(createdPlaylist, 'id')
    await this.migrationStorage.saveDestinationPlaylistId(playlist.id, destinationPlaylistId)
    await this.add(migratableUris(entries), destinationPlaylistId)
  }

  private async storeExistingPlaylistIds(): Promise<void> {
    if ((await this.migrationStorage.existingPlaylistIds()) !== null) {
      return
    }
    const playlistIds: string[] = []
    let offset: number | null = 0
    while (offset !== null) {
      const page = playlistPage(
        await this.destinationClient.send(playlistPageRequest(offset)),
        offset,
      )
      playlistIds.push(...page.values.map(({ id }) => id))
      offset = page.nextOffset
    }
    await this.migrationStorage.saveExistingPlaylistIds(playlistIds)
  }

  private async add(uris: readonly string[], destinationPlaylistId: string): Promise<void> {
    for (let start = 0; start < uris.length; start += ADDED_ENTRIES_LIMIT) {
      const addedUris = uris.slice(start, start + ADDED_ENTRIES_LIMIT)
      await this.destinationClient.send(additionRequest(destinationPlaylistId, addedUris))
    }
  }
}
