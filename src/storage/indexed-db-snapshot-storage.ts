import type {
  CategoryPage,
  Page,
  Playlist,
  PlaylistEntry,
  PlaylistReading,
  ReadCategoryName,
  SnapshotStorage,
} from '../engine/snapshot-storage.ts'
import type { AccountIds } from '../spotify/account-ids.ts'
import type { JobDatabase } from './job-database.ts'

export class IndexedDbSnapshotStorage implements SnapshotStorage {
  private readonly database: JobDatabase

  constructor(database: JobDatabase) {
    this.database = database
  }

  accountIds(): Promise<AccountIds | null> {
    return this.database.read((records) => records.value('snapshot-account-ids'))
  }

  saveAccountIds(accountIds: AccountIds): Promise<void> {
    return this.database.change((records) => records.save('snapshot-account-ids', accountIds))
  }

  playlistPages(): Promise<readonly Page<Playlist>[]> {
    return this.database.read((records) => records.pages('playlist-page'))
  }

  savePlaylistPage(page: Page<Playlist>): Promise<void> {
    return this.database.change((records) => records.addPage('playlist-page', page))
  }

  playlistReading(playlistId: string): Promise<PlaylistReading | null> {
    return this.database.read((records) => records.value('playlist-reading', playlistId))
  }

  startPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    return this.database.change(async (records) => {
      await records.deletePages('entry-page', playlistId)
      await records.save('playlist-reading', reading, playlistId)
    })
  }

  finishPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    return this.database.change((records) => records.save('playlist-reading', reading, playlistId))
  }

  entryPages(playlistId: string): Promise<readonly Page<PlaylistEntry>[]> {
    return this.database.read((records) => records.pages('entry-page', playlistId))
  }

  saveEntryPage(playlistId: string, page: Page<PlaylistEntry>): Promise<void> {
    return this.database.change((records) => records.addPage('entry-page', page, playlistId))
  }

  categoryPages(category: ReadCategoryName): Promise<readonly CategoryPage[]> {
    return this.database.read((records) => records.pages('category-page', category))
  }

  saveCategoryPage(category: ReadCategoryName, page: CategoryPage): Promise<void> {
    return this.database.change((records) => records.addPage('category-page', page, category))
  }

  async isCategoryUnavailable(category: ReadCategoryName): Promise<boolean> {
    const isUnavailable = await this.database.read((records) =>
      records.value('unavailable-category', category),
    )
    return isUnavailable !== null
  }

  markCategoryUnavailable(category: ReadCategoryName): Promise<void> {
    return this.database.change(async (records) => {
      await records.deletePages('category-page', category)
      await records.save('unavailable-category', true, category)
    })
  }
}
