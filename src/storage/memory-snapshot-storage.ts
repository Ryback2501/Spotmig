import type { AccountIds } from '../spotify/account-ids.ts'
import type {
  CategoryPage,
  Page,
  Playlist,
  PlaylistEntry,
  PlaylistReading,
  ReadCategoryName,
  SnapshotStorage,
} from '../engine/snapshot-storage.ts'

export class MemorySnapshotStorage implements SnapshotStorage {
  private savedAccountIds: AccountIds | null = null
  private readonly savedPlaylistPages: Page<Playlist>[] = []
  private readonly readings = new Map<string, PlaylistReading>()
  private readonly savedEntryPages = new Map<string, readonly Page<PlaylistEntry>[]>()
  private readonly savedCategoryPages = new Map<ReadCategoryName, readonly CategoryPage[]>()
  private readonly unavailableCategories = new Set<ReadCategoryName>()

  accountIds(): Promise<AccountIds | null> {
    return Promise.resolve(structuredClone(this.savedAccountIds))
  }

  saveAccountIds(accountIds: AccountIds): Promise<void> {
    this.savedAccountIds = structuredClone(accountIds)
    return Promise.resolve()
  }

  playlistPages(): Promise<readonly Page<Playlist>[]> {
    return Promise.resolve(structuredClone(this.savedPlaylistPages))
  }

  savePlaylistPage(page: Page<Playlist>): Promise<void> {
    this.savedPlaylistPages.push(structuredClone(page))
    return Promise.resolve()
  }

  playlistReading(playlistId: string): Promise<PlaylistReading | null> {
    return Promise.resolve(structuredClone(this.readings.get(playlistId) ?? null))
  }

  startPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    this.savedEntryPages.delete(playlistId)
    this.readings.set(playlistId, structuredClone(reading))
    return Promise.resolve()
  }

  finishPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void> {
    this.readings.set(playlistId, structuredClone(reading))
    return Promise.resolve()
  }

  entryPages(playlistId: string): Promise<readonly Page<PlaylistEntry>[]> {
    return Promise.resolve(structuredClone(this.savedEntryPages.get(playlistId) ?? []))
  }

  saveEntryPage(playlistId: string, page: Page<PlaylistEntry>): Promise<void> {
    const earlierPages = this.savedEntryPages.get(playlistId) ?? []
    this.savedEntryPages.set(playlistId, [...earlierPages, structuredClone(page)])
    return Promise.resolve()
  }

  categoryPages(category: ReadCategoryName): Promise<readonly CategoryPage[]> {
    return Promise.resolve(structuredClone(this.savedCategoryPages.get(category) ?? []))
  }

  saveCategoryPage(category: ReadCategoryName, page: CategoryPage): Promise<void> {
    const earlierPages = this.savedCategoryPages.get(category) ?? []
    this.savedCategoryPages.set(category, [...earlierPages, structuredClone(page)])
    return Promise.resolve()
  }

  isCategoryUnavailable(category: ReadCategoryName): Promise<boolean> {
    return Promise.resolve(this.unavailableCategories.has(category))
  }

  markCategoryUnavailable(category: ReadCategoryName): Promise<void> {
    this.savedCategoryPages.delete(category)
    this.unavailableCategories.add(category)
    return Promise.resolve()
  }
}
