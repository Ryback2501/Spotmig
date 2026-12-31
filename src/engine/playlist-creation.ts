import { textField } from '../spotify/json-fields.ts'
import type { DestinationPlaylists } from './destination-playlists.ts'
import { creationRequest } from './destination-requests.ts'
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

  async create(playlist: Playlist): Promise<string> {
    const existingIds = await this.existingPlaylistIds()
    const lostCopyId = (): Promise<string | null> => this.lostCopyId(playlist.name, existingIds)
    const hasStarted = await this.migrationStorage.hasStartedPlaylistCreation(playlist.id)
    await this.migrationStorage.startPlaylistCreation(playlist.id)
    const adoptedId = hasStarted ? await lostCopyId() : null
    const copyId =
      adoptedId ??
      (await this.destinationWrites.send(creationRequest(playlist), {
        confirmedResult: (body) => textField(body, 'id'),
        findResult: lostCopyId,
        cancel: () => this.migrationStorage.cancelPlaylistCreation(playlist.id),
      }))
    await this.migrationStorage.saveDestinationPlaylistId(playlist.id, copyId)
    return copyId
  }

  private async existingPlaylistIds(): Promise<readonly string[]> {
    const storedIds = await this.migrationStorage.existingPlaylistIds()
    if (storedIds !== null) {
      return storedIds
    }
    const existingIds = await this.destinationPlaylists.ids()
    await this.migrationStorage.saveExistingPlaylistIds(existingIds)
    return existingIds
  }

  private async lostCopyId(
    playlistName: string,
    existingIds: readonly string[],
  ): Promise<string | null> {
    const knownIds = new Set([...existingIds, ...(await this.migrationStorage.copyIds())])
    const emptyPlaylists = await this.destinationPlaylists.emptyOwnedPlaylists()
    const lostCopy = emptyPlaylists.find(
      ({ id, name }) => name === playlistName && !knownIds.has(id),
    )
    return lostCopy?.id ?? null
  }
}
