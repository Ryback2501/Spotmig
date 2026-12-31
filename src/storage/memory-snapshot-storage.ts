import type {
  Page,
  Playlist,
  PlaylistEntry,
  PlaylistReading,
  SnapshotStorage,
  SourceAccount,
} from '../engine/snapshot-storage.ts'

export class MemorySnapshotStorage implements SnapshotStorage {
  private savedAccount: SourceAccount | null = null
  private readonly savedPlaylistPages: Page<Playlist>[] = []
  private readonly readings = new Map<string, PlaylistReading>()
  private readonly savedEntryPages = new Map<string, readonly Page<PlaylistEntry>[]>()

  account(): Promise<SourceAccount | null> {
    return Promise.resolve(structuredClone(this.savedAccount))
  }

  saveAccount(account: SourceAccount): Promise<void> {
    this.savedAccount = structuredClone(account)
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

  categoryPages(): Promise<never> {
    return Promise.reject(new Error('not implemented: category pages'))
  }

  saveCategoryPage(): Promise<never> {
    return Promise.reject(new Error('not implemented: category pages'))
  }

  isCategoryUnavailable(): Promise<never> {
    return Promise.reject(new Error('not implemented: unavailable categories'))
  }

  markCategoryUnavailable(): Promise<never> {
    return Promise.reject(new Error('not implemented: unavailable categories'))
  }
}
