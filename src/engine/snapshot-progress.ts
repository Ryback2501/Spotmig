import type { JobState } from './job-state.ts'
import { LIBRARY_CATEGORIES } from './library-categories.ts'
import type { ProgressListener, SnapshotPart, SnapshotUpdate } from './progress-update.ts'
import type { JobProgress } from './reported-job.ts'
import { isOwned, listedPlaylists } from './snapshot-playlists.ts'
import type { Playlist, ReadCategoryName, SnapshotStorage } from './snapshot-storage.ts'

type SnapshotContents = Pick<SnapshotUpdate, 'readParts' | 'totalCount'>

const NOTHING_READ: SnapshotContents = { readParts: [], totalCount: null }

async function ownedPlaylists(
  snapshotStorage: SnapshotStorage,
): Promise<readonly Playlist[] | null> {
  const accountIds = await snapshotStorage.accountIds()
  const pages = await snapshotStorage.playlistPages()
  if (accountIds === null || pages.at(-1)?.nextOffset !== null) {
    return null
  }
  const playlists = await listedPlaylists(snapshotStorage)
  return playlists.filter((playlist) => isOwned(playlist, accountIds))
}

async function isPlaylistRead(
  playlistId: string,
  snapshotStorage: SnapshotStorage,
): Promise<boolean> {
  const reading = await snapshotStorage.playlistReading(playlistId)
  return reading !== null && reading.status !== 'reading'
}

async function isCategoryRead(
  name: ReadCategoryName,
  snapshotStorage: SnapshotStorage,
): Promise<boolean> {
  const pages = await snapshotStorage.categoryPages(name)
  return pages.at(-1)?.nextStart === null || (await snapshotStorage.isCategoryUnavailable(name))
}

function isPartRead(part: SnapshotPart, snapshotStorage: SnapshotStorage): Promise<boolean> {
  return part.kind === 'playlist'
    ? isPlaylistRead(part.playlist.id, snapshotStorage)
    : isCategoryRead(part.name, snapshotStorage)
}

async function snapshotContents(snapshotStorage: SnapshotStorage): Promise<SnapshotContents> {
  const playlists = await ownedPlaylists(snapshotStorage)
  if (playlists === null) {
    return NOTHING_READ
  }
  const snapshotParts: readonly SnapshotPart[] = [
    ...playlists.map((playlist) => ({ kind: 'playlist', playlist }) as const),
    ...LIBRARY_CATEGORIES.map(({ name }) => ({ kind: 'category', name }) as const),
  ]
  const areRead = await Promise.all(snapshotParts.map((part) => isPartRead(part, snapshotStorage)))
  return {
    readParts: snapshotParts.filter((_part, index) => areRead[index]),
    totalCount: snapshotParts.length,
  }
}

export async function isSnapshotComplete(snapshotStorage: SnapshotStorage): Promise<boolean> {
  const { readParts, totalCount } = await snapshotContents(snapshotStorage)
  return readParts.length === totalCount
}

export class SnapshotProgress implements JobProgress {
  private readonly snapshotStorage: SnapshotStorage
  private readonly progressListener: ProgressListener<SnapshotUpdate>
  private latestContents: SnapshotContents = NOTHING_READ

  constructor(
    snapshotStorage: SnapshotStorage,
    progressListener: ProgressListener<SnapshotUpdate>,
  ) {
    this.snapshotStorage = snapshotStorage
    this.progressListener = progressListener
  }

  snapshotChanged(): Promise<void> {
    return this.report({ state: 'running' })
  }

  async report(state: JobState): Promise<void> {
    if (state.state !== 'paused-storage') {
      this.latestContents = await snapshotContents(this.snapshotStorage)
    }
    this.progressListener({ phase: 'snapshot', state, ...this.latestContents })
  }
}
