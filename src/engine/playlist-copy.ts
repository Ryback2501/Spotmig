import type { DestinationClient } from '../spotify/destination-client.ts'
import { numberField } from '../spotify/json-fields.ts'
import { type AdditionProgress, type CopyContent, NOTHING_ADDED } from './addition-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { laterEntriesRequest } from './playlist-requests.ts'
import { entryPage } from './playlist-responses.ts'

export interface PlaylistCopy {
  readonly sourcePlaylistId: string
  readonly destinationPlaylistId: string
}

export async function storedProgress(
  migrationStorage: MigrationStorage,
  sourcePlaylistId: string,
): Promise<AdditionProgress> {
  return (await migrationStorage.additionProgress(sourcePlaylistId)) ?? NOTHING_ADDED
}

export async function copyContent(
  destinationClient: DestinationClient,
  { destinationPlaylistId }: PlaylistCopy,
  firstIndex: number,
): Promise<CopyContent> {
  const body = await destinationClient.send(laterEntriesRequest(destinationPlaylistId, firstIndex))
  return {
    totalCount: numberField(body, 'total'),
    laterItems: entryPage(body, firstIndex).values.map(({ item }) => item),
  }
}
