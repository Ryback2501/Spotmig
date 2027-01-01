import type { JobState } from './job-state.ts'
import { LIBRARY_CATEGORIES } from './library-categories.ts'
import type { ProgressListener, SnapshotPart, SnapshotUpdate } from './progress-update.ts'
import type { JobProgress } from './reported-job.ts'
import { isOwned, listedPlaylists } from './snapshot-playlists.ts'
import type { Playlist, ReadCategoryName, SnapshotStorage } from './snapshot-storage.ts'

export class SnapshotProgress implements JobProgress {
  private readonly snapshotStorage: SnapshotStorage
  private readonly progressListener: ProgressListener<SnapshotUpdate>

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
    const ownedPlaylists = await this.ownedPlaylists()
    if (ownedPlaylists === null) {
      this.progressListener({ phase: 'snapshot', state, readParts: [], totalCount: null })
      return
    }
    const snapshotParts: readonly SnapshotPart[] = [
      ...ownedPlaylists.map((playlist) => ({ kind: 'playlist', playlist }) as const),
      ...LIBRARY_CATEGORIES.map(({ name }) => ({ kind: 'category', name }) as const),
    ]
    const areRead = await Promise.all(snapshotParts.map((part) => this.isPartRead(part)))
    this.progressListener({
      phase: 'snapshot',
      state,
      readParts: snapshotParts.filter((_part, index) => areRead[index]),
      totalCount: snapshotParts.length,
    })
  }

  private async ownedPlaylists(): Promise<readonly Playlist[] | null> {
    const accountIds = await this.snapshotStorage.accountIds()
    const pages = await this.snapshotStorage.playlistPages()
    if (accountIds === null || pages.at(-1)?.nextOffset !== null) {
      return null
    }
    const playlists = await listedPlaylists(this.snapshotStorage)
    return playlists.filter((playlist) => isOwned(playlist, accountIds))
  }

  private isPartRead(part: SnapshotPart): Promise<boolean> {
    return part.kind === 'playlist'
      ? this.isPlaylistRead(part.playlist.id)
      : this.isCategoryRead(part.name)
  }

  private async isPlaylistRead(playlistId: string): Promise<boolean> {
    const reading = await this.snapshotStorage.playlistReading(playlistId)
    return reading !== null && reading.status !== 'reading'
  }

  private async isCategoryRead(name: ReadCategoryName): Promise<boolean> {
    const pages = await this.snapshotStorage.categoryPages(name)
    return (
      pages.at(-1)?.nextStart === null || (await this.snapshotStorage.isCategoryUnavailable(name))
    )
  }
}
