import type { DestinationClient } from '../spotify/destination-client.ts'
import { textField } from '../spotify/json-fields.ts'
import type { SpotifyRequest } from '../spotify/spotify-request.ts'
import { creationRequest } from './destination-requests.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistAddition } from './playlist-addition.ts'
import { entryPageRequest, playlistPageRequest } from './playlist-requests.ts'
import { entryPage, playlistPage } from './playlist-responses.ts'
import { type PlaylistVerification, playlistVerification } from './playlist-verification.ts'
import { migratableEntries } from './snapshot-entries.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'
import type { Page, Playlist, PlaylistEntry } from './snapshot-storage.ts'

export class PlaylistMigration {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage
  private readonly playlistAddition: PlaylistAddition

  constructor(
    destinationClient: DestinationClient,
    migrationStorage: MigrationStorage,
    playlistAddition: PlaylistAddition,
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
    const destinationPlaylistId = storedId ?? (await this.createCopy(playlist))
    const items = migratableEntries(entries).map(({ item }) => item)
    if (items.length === 0) {
      return
    }
    const copy = { sourcePlaylistId: playlist.id, destinationPlaylistId }
    const copyEdit =
      storedId === null
        ? await this.playlistAddition.start(copy, items)
        : await this.playlistAddition.resume(copy, items)
    const verification: PlaylistVerification =
      copyEdit === null
        ? playlistVerification(entries, await this.destinationEntries(destinationPlaylistId))
        : { status: 'edited-in-destination', ...copyEdit }
    await this.migrationStorage.savePlaylistVerification(playlist.id, verification)
  }

  private async createCopy(playlist: Playlist): Promise<string> {
    await this.readExistingPlaylistIds()
    const createdPlaylist = await this.destinationClient.send(creationRequest(playlist))
    const destinationPlaylistId = textField(createdPlaylist, 'id')
    await this.migrationStorage.saveDestinationPlaylistId(playlist.id, destinationPlaylistId)
    return destinationPlaylistId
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
}
