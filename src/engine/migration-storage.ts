import type { AdditionProgress } from './addition-progress.ts'
import type { CategoryResult } from './category-result.ts'
import type { JobStep } from './job-step.ts'
import type { LatestRun } from './latest-run.ts'
import type { PlaylistVerification } from './playlist-verification.ts'
import type { SavingProgress } from './saving-progress.ts'
import type { CategoryName } from './source-snapshot.ts'

export interface MigrationStorage {
  existingPlaylistIds(): Promise<readonly string[] | null>
  saveExistingPlaylistIds(playlistIds: readonly string[]): Promise<void>
  startPlaylistCreation(sourcePlaylistId: string): Promise<void>
  cancelPlaylistCreation(sourcePlaylistId: string): Promise<void>
  hasStartedPlaylistCreation(sourcePlaylistId: string): Promise<boolean>
  copyIds(): Promise<readonly string[]>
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
  replacePlaylistCopy(sourcePlaylistId: string): Promise<void>
  replacedCopyCount(sourcePlaylistId: string): Promise<number>
  savingProgress(category: CategoryName): Promise<SavingProgress | null>
  saveSavingProgress(category: CategoryName, progress: SavingProgress): Promise<void>
  categoryResult(category: CategoryName): Promise<CategoryResult | null>
  saveCategoryResult(category: CategoryName, result: CategoryResult): Promise<void>
  jobSteps(): Promise<readonly JobStep[]>
  saveJobSteps(steps: readonly JobStep[]): Promise<void>
  latestRun(): Promise<LatestRun | null>
  startRun(run: LatestRun, steps: readonly JobStep[]): Promise<void>
  endRun(): Promise<void>
}
