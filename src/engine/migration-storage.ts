export interface MigrationStorage {
  existingPlaylistIds(): Promise<readonly string[] | null>
  saveExistingPlaylistIds(playlistIds: readonly string[]): Promise<void>
  destinationPlaylistId(sourcePlaylistId: string): Promise<string | null>
  saveDestinationPlaylistId(sourcePlaylistId: string, destinationPlaylistId: string): Promise<void>
  processedPlaylistIds(): Promise<readonly string[]>
  markPlaylistProcessed(sourcePlaylistId: string): Promise<void>
}
