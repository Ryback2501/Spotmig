import { EditedPlaylists } from './edited-playlists.ts'
import type { JobEngine } from './job-engine.ts'
import type { LikedOrder } from './library-migration.ts'
import { migrationParts } from './migration-parts.ts'
import type { MigrationProgress } from './migration-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { Migration, MigrationJob } from './migration.ts'
import { ObservedMigrationStorage } from './observed-migration-storage.ts'
import type { JobOutcome } from './pausable-job.ts'

export class MigrationRun {
  private readonly jobEngine: JobEngine
  private readonly migrationProgress: MigrationProgress
  private readonly migration: Migration

  constructor(
    jobEngine: JobEngine,
    migrationStorage: MigrationStorage,
    migrationProgress: MigrationProgress,
  ) {
    this.jobEngine = jobEngine
    this.migrationProgress = migrationProgress
    const { migration } = migrationParts(
      jobEngine,
      new ObservedMigrationStorage(migrationStorage, migrationProgress),
      new EditedPlaylists(migrationStorage),
    )
    this.migration = migration
  }

  async run(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    await this.migrationProgress.start(job)
    return this.resume(job, likedOrder)
  }

  resume(job: MigrationJob, likedOrder: LikedOrder): Promise<JobOutcome> {
    return this.jobEngine.run(() => this.migration.run(job, likedOrder))
  }

  pause(): void {
    this.jobEngine.pause()
  }
}
