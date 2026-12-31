import type { JobState } from './job-state.ts'
import { LIBRARY_CATEGORIES } from './library-categories.ts'
import type { SnapshotObserver } from './observed-snapshot-storage.ts'
import type { ProgressListener } from './progress-update.ts'
import type { JobProgress } from './reported-job.ts'
import { isOwned, listedPlaylists } from './snapshot-playlists.ts'
import type { Playlist, ReadCategoryName, SnapshotStorage } from './snapshot-storage.ts'

export class SnapshotProgress implements JobProgress, SnapshotObserver {
  private readonly snapshotStorage: SnapshotStorage
  private readonly progressListener: ProgressListener

  constructor(snapshotStorage: SnapshotStorage, progressListener: ProgressListener) {
    this.snapshotStorage = snapshotStorage
    this.progressListener = progressListener
  }

  snapshotChanged(): Promise<void> {
    return this.report({ state: 'running' })
  }

  async report(state: JobState): Promise<void> {
    const ownedPlaylists = await this.ownedPlaylists()
    if (ownedPlaylists === null) {
      this.progressListener({ phase: 'snapshot', state, readCount: 0, totalCount: null })
      return
    }
    const arePlaylistsRead = await Promise.all(ownedPlaylists.map(({ id }) => this.isRead(id)))
    const areCategoriesRead = await Promise.all(
      LIBRARY_CATEGORIES.map(({ name }) => this.isCategoryRead(name)),
    )
    const areRead = [...arePlaylistsRead, ...areCategoriesRead]
    this.progressListener({
      phase: 'snapshot',
      state,
      readCount: areRead.filter(Boolean).length,
      totalCount: areRead.length,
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

  private async isRead(playlistId: string): Promise<boolean> {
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
