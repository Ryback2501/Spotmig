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
}
