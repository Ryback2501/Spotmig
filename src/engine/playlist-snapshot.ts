import type { AccountIds } from '../spotify/account-ids.ts'
import type { SourceClient } from '../spotify/source-client.ts'
import { entryPage, playlistPage, playlistVersion, sourceAccount } from './playlist-responses.ts'
import {
  ACCOUNT_REQUEST,
  entryPageRequest,
  playlistPageRequest,
  versionRequest,
} from './playlist-requests.ts'
import { isOwned, listedPlaylists } from './snapshot-playlists.ts'
import type { Page, Playlist, PlaylistReading, SnapshotStorage } from './snapshot-storage.ts'

const MAXIMUM_READS = 3

function offsetAfter(pages: readonly Page<unknown>[]): number | null {
  const lastPage = pages.at(-1)
  return lastPage === undefined ? 0 : lastPage.nextOffset
}

function readingAfter(reading: PlaylistReading, version: string): PlaylistReading {
  if (version === reading.version) {
    return { ...reading, status: 'complete' }
  }
  if (reading.attempt === MAXIMUM_READS) {
    return { ...reading, status: 'source-changing' }
  }
  return { status: 'reading', attempt: reading.attempt + 1, version }
}

export class PlaylistSnapshot {
  private readonly sourceClient: SourceClient
  private readonly snapshotStorage: SnapshotStorage
  private readonly sourceAccountIds: AccountIds | undefined

  constructor(
    sourceClient: SourceClient,
    snapshotStorage: SnapshotStorage,
    sourceAccountIds?: AccountIds,
  ) {
    this.sourceClient = sourceClient
    this.snapshotStorage = snapshotStorage
    this.sourceAccountIds = sourceAccountIds
  }

  async take(): Promise<void> {
    if (this.sourceAccountIds !== undefined) {
      throw new Error('not implemented: a snapshot that knows the ids of SOURCE')
    }
    const account =
      (await this.snapshotStorage.account()) ??
      sourceAccount(await this.sourceClient.send(ACCOUNT_REQUEST))
    await this.snapshotStorage.saveAccount(account)
    await this.readPlaylistList()
    const playlists = await listedPlaylists(this.snapshotStorage)
    for (const playlist of playlists.filter((listed) => isOwned(listed, account))) {
      await this.readPlaylist(playlist)
    }
  }

  private async readPlaylistList(): Promise<void> {
    let offset = offsetAfter(await this.snapshotStorage.playlistPages())
    while (offset !== null) {
      const page = playlistPage(await this.sourceClient.send(playlistPageRequest(offset)), offset)
      await this.snapshotStorage.savePlaylistPage(page)
      offset = page.nextOffset
    }
  }

  private async readPlaylist({ id, version }: Playlist): Promise<void> {
    let reading = await this.snapshotStorage.playlistReading(id)
    if (reading === null) {
      reading = { status: 'reading', attempt: 1, version }
      await this.snapshotStorage.startPlaylistReading(id, reading)
    }
    while (reading.status === 'reading') {
      await this.readEntries(id)
      const versionAfter = playlistVersion(await this.sourceClient.send(versionRequest(id)))
      reading = readingAfter(reading, versionAfter)
      await this.saveReading(id, reading)
    }
  }

  private async readEntries(playlistId: string): Promise<void> {
    let offset = offsetAfter(await this.snapshotStorage.entryPages(playlistId))
    while (offset !== null) {
      const page = entryPage(
        await this.sourceClient.send(entryPageRequest(playlistId, offset)),
        offset,
      )
      await this.snapshotStorage.saveEntryPage(playlistId, page)
      offset = page.nextOffset
    }
  }

  private saveReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    return reading.status === 'reading'
      ? this.snapshotStorage.startPlaylistReading(playlistId, reading)
      : this.snapshotStorage.finishPlaylistReading(playlistId, reading)
  }
}
