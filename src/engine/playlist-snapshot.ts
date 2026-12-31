import type { SourceClient } from '../spotify/source-client.ts'
import { entryPage, playlistPage, playlistVersion, sourceAccount } from './playlist-answers.ts'
import {
  ACCOUNT_REQUEST,
  entryPageRequest,
  playlistPageRequest,
  versionRequest,
} from './playlist-requests.ts'
import { isOwned } from './snapshot-playlists.ts'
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
  private readonly client: SourceClient
  private readonly storage: SnapshotStorage

  constructor(client: SourceClient, storage: SnapshotStorage) {
    this.client = client
    this.storage = storage
  }

  async take(): Promise<void> {
    const account =
      (await this.storage.account()) ?? sourceAccount(await this.client.send(ACCOUNT_REQUEST))
    await this.storage.saveAccount(account)
    await this.readPlaylistList()
    const pages = await this.storage.playlistPages()
    const playlists = pages.flatMap((page) => page.values)
    for (const playlist of playlists.filter((listed) => isOwned(listed, account))) {
      await this.readPlaylist(playlist)
    }
  }

  private async readPlaylistList(): Promise<void> {
    let offset = offsetAfter(await this.storage.playlistPages())
    while (offset !== null) {
      const page = playlistPage(await this.client.send(playlistPageRequest(offset)), offset)
      await this.storage.savePlaylistPage(page)
      offset = page.nextOffset
    }
  }

  private async readPlaylist({ id, version }: Playlist): Promise<void> {
    let reading = await this.storage.playlistReading(id)
    if (reading === null) {
      reading = { status: 'reading', attempt: 1, version }
      await this.storage.startPlaylistReading(id, reading)
    }
    while (reading.status === 'reading') {
      await this.readEntries(id)
      const versionAfter = playlistVersion(await this.client.send(versionRequest(id)))
      reading = readingAfter(reading, versionAfter)
      await this.saveReading(id, reading)
    }
  }

  private async readEntries(playlistId: string): Promise<void> {
    let offset = offsetAfter(await this.storage.entryPages(playlistId))
    while (offset !== null) {
      const page = entryPage(await this.client.send(entryPageRequest(playlistId, offset)), offset)
      await this.storage.saveEntryPage(playlistId, page)
      offset = page.nextOffset
    }
  }

  private saveReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    return reading.status === 'reading'
      ? this.storage.startPlaylistReading(playlistId, reading)
      : this.storage.finishPlaylistReading(playlistId, reading)
  }
}
