import type { DestinationClient } from '../spotify/destination-client.ts'
import { textField } from '../spotify/json-fields.ts'
import type { SpotifyRequest } from '../spotify/spotify-request.ts'
import { batchesOf } from './batches.ts'
import { ADDED_ENTRIES_LIMIT, additionRequest, creationRequest } from './destination-requests.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { entryPageRequest, playlistPageRequest } from './playlist-requests.ts'
import { entryPage, playlistPage } from './playlist-responses.ts'
import type { PlaylistAddition } from './playlist-addition.ts'
import { playlistVerification } from './playlist-verification.ts'
import { migratableEntries } from './snapshot-entries.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'
import type { Page, PlaylistEntry } from './snapshot-storage.ts'

export class PlaylistMigration {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage
  private readonly playlistAddition: PlaylistAddition | undefined

  constructor(
    destinationClient: DestinationClient,
    migrationStorage: MigrationStorage,
    playlistAddition?: PlaylistAddition,
  ) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
    this.playlistAddition = playlistAddition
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
    const storedId = await this.migrationStorage.destinationPlaylistId(playlist.id)
    if (this.playlistAddition !== undefined && storedId !== null) {
      throw new Error('not implemented: resuming a copy')
    }
    await this.readExistingPlaylistIds()
    const createdPlaylist = await this.destinationClient.send(creationRequest(playlist))
    const destinationPlaylistId = textField(createdPlaylist, 'id')
    await this.migrationStorage.saveDestinationPlaylistId(playlist.id, destinationPlaylistId)
    const uris = migratableEntries(entries).map(({ item }) => item.uri)
    if (uris.length > 0) {
      await this.add(uris, destinationPlaylistId)
      const foundEntries = await this.destinationEntries(destinationPlaylistId)
      const verification = playlistVerification(entries, foundEntries)
      await this.migrationStorage.savePlaylistVerification(playlist.id, verification)
    }
  }

  private async readExistingPlaylistIds(): Promise<void> {
    if ((await this.migrationStorage.existingPlaylistIds()) !== null) {
      return
    }
    const playlists = await this.everyPage(playlistPageRequest, playlistPage)
    await this.migrationStorage.saveExistingPlaylistIds(playlists.map(({ id }) => id))
  }

  private destinationEntries(destinationPlaylistId: string): Promise<readonly PlaylistEntry[]> {
    return this.everyPage((offset) => entryPageRequest(destinationPlaylistId, offset), entryPage)
  }

  private async everyPage<Value>(
    pageRequest: (offset: number) => SpotifyRequest,
    pageOf: (body: unknown, offset: number) => Page<Value>,
  ): Promise<readonly Value[]> {
    const values: Value[] = []
    let offset: number | null = 0
    while (offset !== null) {
      const page: Page<Value> = pageOf(
        await this.destinationClient.send(pageRequest(offset)),
        offset,
      )
      values.push(...page.values)
      offset = page.nextOffset
    }
    return values
  }

  private async add(uris: readonly string[], destinationPlaylistId: string): Promise<void> {
    for (const addedUris of batchesOf(uris, ADDED_ENTRIES_LIMIT)) {
      await this.destinationClient.send(additionRequest(destinationPlaylistId, addedUris))
    }
  }
}
