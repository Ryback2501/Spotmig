import type { DestinationClient } from '../spotify/destination-client.ts'
import { numberField } from '../spotify/json-fields.ts'
import type { CopyContent } from './addition-progress.ts'
import { unconfirmedEntriesRequest } from './playlist-requests.ts'
import { entryPage } from './playlist-responses.ts'

export interface PlaylistCopy {
  readonly sourcePlaylistId: string
  readonly destinationPlaylistId: string
}

export async function copyContent(
  destinationClient: DestinationClient,
  { destinationPlaylistId }: PlaylistCopy,
  firstIndex: number,
): Promise<CopyContent> {
  const body = await destinationClient.send(
    unconfirmedEntriesRequest(destinationPlaylistId, firstIndex),
  )
  return {
    totalCount: numberField(body, 'total'),
    laterItems: entryPage(body, firstIndex).values.map(({ item }) => item),
  }
}
