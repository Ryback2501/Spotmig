import type { AccountIdsReader } from '../spotify/account-ids.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import type { SpotifyRequest } from '../spotify/spotify-request.ts'
import { entryPageRequest, playlistPageRequest } from './playlist-requests.ts'
import { emptyPlaylistPage, entryPage, playlistPage } from './playlist-responses.ts'
import { isOwned } from './snapshot-playlists.ts'
import type { Page, Playlist, PlaylistEntry } from './snapshot-storage.ts'

export class DestinationPlaylists {
  private readonly destinationClient: DestinationClient
  private readonly accountIdsReader: AccountIdsReader

  constructor(destinationClient: DestinationClient, accountIdsReader: AccountIdsReader) {
    this.destinationClient = destinationClient
    this.accountIdsReader = accountIdsReader
  }

  async ids(): Promise<readonly string[]> {
    const playlists = await this.everyPage(playlistPageRequest, playlistPage)
    return playlists.map(({ id }) => id)
  }

  async emptyOwnedPlaylists(): Promise<readonly Playlist[]> {
    const accountIds = await this.accountIdsReader.accountIds()
    const emptyPlaylists = await this.everyPage(playlistPageRequest, emptyPlaylistPage)
    return emptyPlaylists.filter((playlist) => isOwned(playlist, accountIds))
  }

  entries(playlistId: string): Promise<readonly PlaylistEntry[]> {
    return this.everyPage((offset) => entryPageRequest(playlistId, offset), entryPage)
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
