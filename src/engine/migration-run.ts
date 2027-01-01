import { EditedPlaylists } from './edited-playlists.ts'
import type { FailedItemsRetry } from './failed-items-retry.ts'
import { type FinalReport, finalReport } from './final-report.ts'
import type { JobEngine } from './job-engine.ts'
import type { JobState } from './job-state.ts'
import { newRun } from './latest-run.ts'
import type { LikedOrder } from './library-migration.ts'
import { migrationParts } from './migration-parts.ts'
import type { MigrationProgress } from './migration-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { Migration, MigrationJob } from './migration.ts'
import { ObservedMigrationStorage } from './observed-migration-storage.ts'
import type { JobOutcome } from './pausable-job.ts'

export class MigrationRun {
  private readonly jobEngine: JobEngine
  private readonly migrationStorage: MigrationStorage
  private readonly migrationProgress: MigrationProgress
  private readonly migration: Migration
  private readonly failedItemsRetry: FailedItemsRetry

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
  }

  async run(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    await this.migrationStorage.startRun(
      newRun('migration', job, likedOrder),
      await this.migrationProgress.firstSteps(job),
    )
    return this.resume(job, likedOrder)
  }

  async retry(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    const retryableJob = await this.failedItemsRetry.retryableJob(job)
    await this.migrationStorage.startRun(
      newRun('retry', job, likedOrder),
      await this.migrationProgress.retrySteps(retryableJob),
    )
    return this.resume(job, likedOrder)
  }

  resume(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    return this.jobEngine.run(async () => {
      const latestRun = await this.migrationStorage.latestRun()
      const work = latestRun?.kind === 'retry' ? this.failedItemsRetry : this.migration
      await work.run(job, likedOrder)
      await this.migrationStorage.endRun()
    })
  }

  reportState(state: JobState): Promise<void> {
    return this.migrationProgress.report(state)
  }

  pause(): void {
    this.jobEngine.pause()
  }

  report(job: MigrationJob): Promise<FinalReport> {
    return finalReport(job, this.migrationStorage)
  }
}
