import type { AccountIds } from '../spotify/account-ids.ts'
import type {
  CategoryPage,
  Page,
  Playlist,
  PlaylistEntry,
  PlaylistReading,
  ReadCategoryName,
  SnapshotStorage,
} from './snapshot-storage.ts'

export interface SnapshotObserver {
  snapshotChanged(): Promise<void>
}

export class ObservedSnapshotStorage implements SnapshotStorage {
  private readonly snapshotStorage: SnapshotStorage
  private readonly snapshotObserver: SnapshotObserver

  constructor(snapshotStorage: SnapshotStorage, snapshotObserver: SnapshotObserver) {
    this.snapshotStorage = snapshotStorage
    this.snapshotObserver = snapshotObserver
  }

  accountIds(): Promise<AccountIds | null> {
    return this.snapshotStorage.accountIds()
  }

  saveAccountIds(accountIds: AccountIds): Promise<void> {
    return this.snapshotStorage.saveAccountIds(accountIds)
  }

  playlistPages(): Promise<readonly Page<Playlist>[]> {
    return this.snapshotStorage.playlistPages()
  }

  async savePlaylistPage(page: Page<Playlist>): Promise<void> {
    await this.snapshotStorage.savePlaylistPage(page)
    if (page.nextOffset === null) {
      await this.snapshotObserver.snapshotChanged()
    }
  }

  playlistReading(playlistId: string): Promise<PlaylistReading | null> {
    return this.snapshotStorage.playlistReading(playlistId)
  }

  startPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    return this.snapshotStorage.startPlaylistReading(playlistId, reading)
  }

  async finishPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    await this.snapshotStorage.finishPlaylistReading(playlistId, reading)
    await this.snapshotObserver.snapshotChanged()
  }

  entryPages(playlistId: string): Promise<readonly Page<PlaylistEntry>[]> {
    return this.snapshotStorage.entryPages(playlistId)
  }

  saveEntryPage(playlistId: string, page: Page<PlaylistEntry>): Promise<void> {
    return this.snapshotStorage.saveEntryPage(playlistId, page)
  }

  categoryPages(category: ReadCategoryName): Promise<readonly CategoryPage[]> {
    return this.snapshotStorage.categoryPages(category)
  }

  async saveCategoryPage(category: ReadCategoryName, page: CategoryPage): Promise<void> {
    await this.snapshotStorage.saveCategoryPage(category, page)
    if (page.nextStart === null) {
      await this.snapshotObserver.snapshotChanged()
    }
  }

  isCategoryUnavailable(category: ReadCategoryName): Promise<boolean> {
    return this.snapshotStorage.isCategoryUnavailable(category)
  }

  async markCategoryUnavailable(category: ReadCategoryName): Promise<void> {
    await this.snapshotStorage.markCategoryUnavailable(category)
    await this.snapshotObserver.snapshotChanged()
  }
}
