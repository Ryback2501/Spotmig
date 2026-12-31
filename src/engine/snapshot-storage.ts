export type EntrySkipReason = 'local-file' | 'unavailable'
export type PlaylistSkipReason = 'source-changing'

export interface SourceAccount {
  readonly accountId: string
  readonly userId: string
}

export interface Playlist {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly isPublic: boolean
  readonly isCollaborative: boolean
  readonly owner: { readonly id: string; readonly name: string }
  readonly coverUrl: string | null
  readonly version: string
}

export interface PlaylistItem {
  readonly uri: string
  readonly type: 'track' | 'episode'
  readonly name: string
  readonly artists: readonly string[]
  readonly coverUrl: string | null
}

export interface PlaylistEntry {
  readonly position: number
  readonly item: PlaylistItem | null
  readonly skipReason: EntrySkipReason | null
}

export type ReadCategoryName =
  'likedSongs' | 'albums' | 'artists' | 'podcasts' | 'episodes' | 'audiobooks'

export interface LibraryItem {
  readonly uri: string
  readonly type: 'track' | 'album' | 'artist' | 'playlist' | 'show' | 'episode' | 'audiobook'
  readonly name: string
  readonly artists: readonly string[]
  readonly coverUrl: string | null
}

export interface CategoryEntry {
  readonly position: number
  readonly item: LibraryItem | null
  readonly skipReason: 'unavailable' | null
  readonly addedAt: string | null
}

export interface CategoryPage {
  readonly entries: readonly CategoryEntry[]
  readonly nextStart: string | null
}

export interface Page<Value> {
  readonly values: readonly Value[]
  readonly nextOffset: number | null
}

export interface PlaylistReading {
  readonly status: 'reading' | 'complete' | PlaylistSkipReason
  readonly attempt: number
  readonly version: string
}

export interface SnapshotStorage {
  account(): Promise<SourceAccount | null>
  saveAccount(account: SourceAccount): Promise<void>
  playlistPages(): Promise<readonly Page<Playlist>[]>
  savePlaylistPage(page: Page<Playlist>): Promise<void>
  playlistReading(playlistId: string): Promise<PlaylistReading | null>
  startPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void>
  finishPlaylistReading(playlistId: string, reading: PlaylistReading): Promise<void>
  entryPages(playlistId: string): Promise<readonly Page<PlaylistEntry>[]>
  saveEntryPage(playlistId: string, page: Page<PlaylistEntry>): Promise<void>
  categoryPages(category: ReadCategoryName): Promise<readonly CategoryPage[]>
  saveCategoryPage(category: ReadCategoryName, page: CategoryPage): Promise<void>
  isCategoryUnavailable(category: ReadCategoryName): Promise<boolean>
  markCategoryUnavailable(category: ReadCategoryName): Promise<void>
}
