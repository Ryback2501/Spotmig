import { EditedPlaylists } from './edited-playlists.ts'
import type { FailedItemsRetry } from './failed-items-retry.ts'
import { type FinalReport, finalReport } from './final-report.ts'
import type { JobEngine } from './job-engine.ts'
import type { LikedOrder } from './library-migration.ts'
import { migrationParts } from './migration-parts.ts'
import type { MigrationProgress } from './migration-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { Migration, MigrationJob } from './migration.ts'
import { ObservedMigrationStorage } from './observed-migration-storage.ts'
import type { JobOutcome } from './pausable-job.ts'

type MigrationWork = Pick<Migration, 'run'>

export class MigrationRun {
  private readonly jobEngine: JobEngine
  private readonly migrationStorage: MigrationStorage
  private readonly migrationProgress: MigrationProgress
  private readonly migration: Migration
  private readonly failedItemsRetry: FailedItemsRetry
  private currentWork: MigrationWork

  constructor(
    jobEngine: JobEngine,
    migrationStorage: MigrationStorage,
    migrationProgress: MigrationProgress,
  ) {
    this.jobEngine = jobEngine
    this.migrationStorage = migrationStorage
    this.migrationProgress = migrationProgress
    const { migration, failedItemsRetry } = migrationParts(
      jobEngine,
      new ObservedMigrationStorage(migrationStorage, migrationProgress),
      new EditedPlaylists(migrationStorage),
    )
    this.migration = migration
    this.failedItemsRetry = failedItemsRetry
    this.currentWork = migration
  }

  async run(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    this.currentWork = this.migration
    await this.migrationProgress.start(job)
    return this.resume(job, likedOrder)
  }

  async retry(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    this.currentWork = this.failedItemsRetry
    await this.migrationProgress.startRetry(await this.failedItemsRetry.retryableJob(job))
    return this.resume(job, likedOrder)
  }

  resume(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    return this.jobEngine.run(() => this.currentWork.run(job, likedOrder))
  }

  pause(): void {
    this.jobEngine.pause()
  }

  report(job: MigrationJob): Promise<FinalReport> {
    return finalReport(job, this.migrationStorage)
  }
}
