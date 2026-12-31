import type { CategoryResult } from './category-result.ts'
import type { PlaylistVerification } from './playlist-verification.ts'
import type { CategoryName } from './source-snapshot.ts'

export interface AdditionProgress {
  readonly confirmedCount: number
  readonly pendingUris: readonly string[]
}

export interface MigrationStorage {
  existingPlaylistIds(): Promise<readonly string[] | null>
  saveExistingPlaylistIds(playlistIds: readonly string[]): Promise<void>
  destinationPlaylistId(sourcePlaylistId: string): Promise<string | null>
  saveDestinationPlaylistId(sourcePlaylistId: string, destinationPlaylistId: string): Promise<void>
  additionProgress(sourcePlaylistId: string): Promise<AdditionProgress | null>
  saveAdditionProgress(sourcePlaylistId: string, progress: AdditionProgress): Promise<void>
  playlistVerification(sourcePlaylistId: string): Promise<PlaylistVerification | null>
  savePlaylistVerification(
    sourcePlaylistId: string,
    verification: PlaylistVerification,
  ): Promise<void>
  processedPlaylistIds(): Promise<readonly string[]>
  markPlaylistProcessed(sourcePlaylistId: string): Promise<void>
  forgetPlaylistCopy(sourcePlaylistId: string): Promise<void>
  categoryResult(category: CategoryName): Promise<CategoryResult | null>
  saveCategoryResult(category: CategoryName, result: CategoryResult): Promise<void>
}
