import type { AdditionProgress } from '../engine/addition-progress.ts'
import type { CategoryResult } from '../engine/category-result.ts'
import type { JobStep } from '../engine/job-step.ts'
import type { LatestRun } from '../engine/latest-run.ts'
import type { MigrationStorage } from '../engine/migration-storage.ts'
import type { PlaylistVerification } from '../engine/playlist-verification.ts'
import type { SavingProgress } from '../engine/saving-progress.ts'
import type { CategoryName } from '../engine/source-snapshot.ts'

export class MemoryMigrationStorage implements MigrationStorage {
  private savedExistingPlaylistIds: readonly string[] | null = null
  private readonly startedCreationIds = new Set<string>()
  private readonly everyCopyId = new Set<string>()
  private readonly destinationPlaylistIds = new Map<string, string>()
  private readonly additionProgresses = new Map<string, AdditionProgress>()
  private readonly verifications = new Map<string, PlaylistVerification>()
  private readonly processedIds = new Set<string>()
  private readonly replacedCopyCounts = new Map<string, number>()
  private readonly savingProgresses = new Map<CategoryName, SavingProgress>()
  private readonly categoryResults = new Map<CategoryName, CategoryResult>()
  private savedJobSteps: readonly JobStep[] = []
  private savedRun: LatestRun | null = null

  existingPlaylistIds(): Promise<readonly string[] | null> {
    return Promise.resolve(structuredClone(this.savedExistingPlaylistIds))
  }

  saveExistingPlaylistIds(playlistIds: readonly string[]): Promise<void> {
    this.savedExistingPlaylistIds = structuredClone(playlistIds)
    return Promise.resolve()
  }

  startPlaylistCreation(sourcePlaylistId: string): Promise<void> {
    this.startedCreationIds.add(sourcePlaylistId)
    return Promise.resolve()
  }

  cancelPlaylistCreation(sourcePlaylistId: string): Promise<void> {
    this.startedCreationIds.delete(sourcePlaylistId)
    return Promise.resolve()
  }

  hasStartedPlaylistCreation(sourcePlaylistId: string): Promise<boolean> {
    return Promise.resolve(this.startedCreationIds.has(sourcePlaylistId))
  }

  copyIds(): Promise<readonly string[]> {
    return Promise.resolve([...this.everyCopyId])
  }

  destinationPlaylistId(sourcePlaylistId: string): Promise<string | null> {
    return Promise.resolve(this.destinationPlaylistIds.get(sourcePlaylistId) ?? null)
  }

  saveDestinationPlaylistId(
    sourcePlaylistId: string,
    destinationPlaylistId: string,
  ): Promise<void> {
    this.destinationPlaylistIds.set(sourcePlaylistId, destinationPlaylistId)
    this.everyCopyId.add(destinationPlaylistId)
    return Promise.resolve()
  }

  additionProgress(sourcePlaylistId: string): Promise<AdditionProgress | null> {
    return Promise.resolve(structuredClone(this.additionProgresses.get(sourcePlaylistId) ?? null))
  }

  saveAdditionProgress(sourcePlaylistId: string, progress: AdditionProgress): Promise<void> {
    this.additionProgresses.set(sourcePlaylistId, structuredClone(progress))
    return Promise.resolve()
  }

  playlistVerification(sourcePlaylistId: string): Promise<PlaylistVerification | null> {
    return Promise.resolve(structuredClone(this.verifications.get(sourcePlaylistId) ?? null))
  }

  savePlaylistVerification(
    sourcePlaylistId: string,
    verification: PlaylistVerification,
  ): Promise<void> {
    this.verifications.set(sourcePlaylistId, structuredClone(verification))
    return Promise.resolve()
  }

  processedPlaylistIds(): Promise<readonly string[]> {
    return Promise.resolve([...this.processedIds])
  }

  markPlaylistProcessed(sourcePlaylistId: string): Promise<void> {
    this.processedIds.add(sourcePlaylistId)
    return Promise.resolve()
  }

  replacePlaylistCopy(sourcePlaylistId: string): Promise<void> {
    const replacedCopyCount = this.replacedCopyCounts.get(sourcePlaylistId) ?? 0
    this.replacedCopyCounts.set(sourcePlaylistId, replacedCopyCount + 1)
    this.startedCreationIds.delete(sourcePlaylistId)
    this.destinationPlaylistIds.delete(sourcePlaylistId)
    this.additionProgresses.delete(sourcePlaylistId)
    this.verifications.delete(sourcePlaylistId)
    this.processedIds.delete(sourcePlaylistId)
    return Promise.resolve()
  }

  replacedCopyCount(sourcePlaylistId: string): Promise<number> {
    return Promise.resolve(this.replacedCopyCounts.get(sourcePlaylistId) ?? 0)
  }

  savingProgress(category: CategoryName): Promise<SavingProgress | null> {
    return Promise.resolve(structuredClone(this.savingProgresses.get(category) ?? null))
  }

  saveSavingProgress(category: CategoryName, progress: SavingProgress): Promise<void> {
    this.savingProgresses.set(category, structuredClone(progress))
    return Promise.resolve()
  }

  categoryResult(category: CategoryName): Promise<CategoryResult | null> {
    return Promise.resolve(structuredClone(this.categoryResults.get(category) ?? null))
  }

  saveCategoryResult(category: CategoryName, result: CategoryResult): Promise<void> {
    this.categoryResults.set(category, structuredClone(result))
    return Promise.resolve()
  }

  jobSteps(): Promise<readonly JobStep[]> {
    return Promise.resolve(structuredClone(this.savedJobSteps))
  }

  saveJobSteps(steps: readonly JobStep[]): Promise<void> {
    this.savedJobSteps = structuredClone(steps)
    return Promise.resolve()
  }

  latestRun(): Promise<LatestRun | null> {
    return Promise.resolve(structuredClone(this.savedRun))
  }

  startRun(run: LatestRun, steps: readonly JobStep[]): Promise<void> {
    this.savedRun = structuredClone(run)
    this.savedJobSteps = structuredClone(steps)
    return Promise.resolve()
  }

  endRun(): Promise<void> {
    this.savedRun = this.savedRun === null ? null : { ...this.savedRun, hasEnded: true }
    return Promise.resolve()
  }
}
