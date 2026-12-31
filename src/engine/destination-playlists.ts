import type { AccountIdsReader } from '../spotify/account-ids.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import type { Playlist, PlaylistEntry } from './snapshot-storage.ts'

export class DestinationPlaylists {
  private readonly destinationClient: DestinationClient
  private readonly accountIdsReader: AccountIdsReader

  constructor(destinationClient: DestinationClient, accountIdsReader: AccountIdsReader) {
    this.destinationClient = destinationClient
    this.accountIdsReader = accountIdsReader
  }

  ids(): Promise<readonly string[]> {
    return this.missing()
  }

  emptyOwned(): Promise<readonly Playlist[]> {
    return this.missing()
  }

  entries(playlistId: string): Promise<readonly PlaylistEntry[]> {
    return playlistId === '' ? Promise.resolve([]) : this.missing()
  }

  private missing<Value>(): Promise<readonly Value[]> {
    const parts = [this.destinationClient, this.accountIdsReader].length
    return Promise.reject(new Error(`not implemented: reading DESTINATION with ${parts} parts`))
  }
}
