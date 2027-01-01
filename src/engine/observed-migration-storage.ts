import type { AdditionProgress } from './addition-progress.ts'
import type { CategoryResult } from './category-result.ts'
import type { JobStep } from './job-step.ts'
import type { LatestRun } from './latest-run.ts'
import type { MigrationProgress } from './migration-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistVerification } from './playlist-verification.ts'
import type { SavingProgress } from './saving-progress.ts'
import type { CategoryName } from './source-snapshot.ts'

export class ObservedMigrationStorage implements MigrationStorage {
  private readonly migrationStorage: MigrationStorage
  private readonly migrationProgress: MigrationProgress

  constructor(migrationStorage: MigrationStorage, migrationProgress: MigrationProgress) {
    this.migrationStorage = migrationStorage
    this.migrationProgress = migrationProgress
  }

  existingPlaylistIds(): Promise<readonly string[] | null> {
    return this.migrationStorage.existingPlaylistIds()
  }

  saveExistingPlaylistIds(playlistIds: readonly string[]): Promise<void> {
    return this.migrationStorage.saveExistingPlaylistIds(playlistIds)
  }

  startPlaylistCreation(sourcePlaylistId: string): Promise<void> {
    return this.migrationStorage.startPlaylistCreation(sourcePlaylistId)
  }

  cancelPlaylistCreation(sourcePlaylistId: string): Promise<void> {
    return this.migrationStorage.cancelPlaylistCreation(sourcePlaylistId)
  }

  hasStartedPlaylistCreation(sourcePlaylistId: string): Promise<boolean> {
    return this.migrationStorage.hasStartedPlaylistCreation(sourcePlaylistId)
  }

  copyIds(): Promise<readonly string[]> {
    return this.migrationStorage.copyIds()
  }

  destinationPlaylistId(sourcePlaylistId: string): Promise<string | null> {
    return this.migrationStorage.destinationPlaylistId(sourcePlaylistId)
  }

  saveDestinationPlaylistId(
    sourcePlaylistId: string,
    destinationPlaylistId: string,
  ): Promise<void> {
    return this.migrationStorage.saveDestinationPlaylistId(sourcePlaylistId, destinationPlaylistId)
  }

  additionProgress(sourcePlaylistId: string): Promise<AdditionProgress | null> {
    return this.migrationStorage.additionProgress(sourcePlaylistId)
  }

  async saveAdditionProgress(sourcePlaylistId: string, progress: AdditionProgress): Promise<void> {
    await this.migrationStorage.saveAdditionProgress(sourcePlaylistId, progress)
    await this.migrationProgress.playlistChanged(sourcePlaylistId)
  }

  playlistVerification(sourcePlaylistId: string): Promise<PlaylistVerification | null> {
    return this.migrationStorage.playlistVerification(sourcePlaylistId)
  }

  async savePlaylistVerification(
    sourcePlaylistId: string,
    verification: PlaylistVerification,
  ): Promise<void> {
    await this.migrationStorage.savePlaylistVerification(sourcePlaylistId, verification)
    await this.migrationProgress.playlistChanged(sourcePlaylistId)
  }

  processedPlaylistIds(): Promise<readonly string[]> {
    return this.migrationStorage.processedPlaylistIds()
  }

  async markPlaylistProcessed(sourcePlaylistId: string): Promise<void> {
    await this.migrationStorage.markPlaylistProcessed(sourcePlaylistId)
    await this.migrationProgress.playlistChanged(sourcePlaylistId)
  }

  replacePlaylistCopy(sourcePlaylistId: string): Promise<void> {
    return this.migrationStorage.replacePlaylistCopy(sourcePlaylistId)
  }

  replacedCopyCount(sourcePlaylistId: string): Promise<number> {
    return this.migrationStorage.replacedCopyCount(sourcePlaylistId)
  }

  savingProgress(category: CategoryName): Promise<SavingProgress | null> {
    return this.migrationStorage.savingProgress(category)
  }

  async saveSavingProgress(category: CategoryName, progress: SavingProgress): Promise<void> {
    await this.migrationStorage.saveSavingProgress(category, progress)
    if (progress.processedCount > 0) {
      await this.migrationProgress.categoryChanged(category)
    }
  }

  categoryResult(category: CategoryName): Promise<CategoryResult | null> {
    return this.migrationStorage.categoryResult(category)
  }

  async saveCategoryResult(category: CategoryName, result: CategoryResult): Promise<void> {
    await this.migrationStorage.saveCategoryResult(category, result)
    await this.migrationProgress.categoryChanged(category)
  }

  jobSteps(): Promise<readonly JobStep[]> {
    return this.migrationStorage.jobSteps()
  }

  saveJobSteps(steps: readonly JobStep[]): Promise<void> {
    return this.migrationStorage.saveJobSteps(steps)
  }

  latestRun(): Promise<LatestRun | null> {
    return this.migrationStorage.latestRun()
  }

  startRun(run: LatestRun, steps: readonly JobStep[]): Promise<void> {
    return this.migrationStorage.startRun(run, steps)
  }

  endRun(): Promise<void> {
    return this.migrationStorage.endRun()
  }
}
