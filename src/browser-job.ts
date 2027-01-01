import { AccountConnections } from './engine/account-connections.ts'
import { type FinalReport, finalReport } from './engine/final-report.ts'
import { JobEngine, type JobEngineDependencies } from './engine/job-engine.ts'
import { type JobLibrary, jobLibrary } from './engine/job-library.ts'
import type { JobPause } from './engine/job-pause.ts'
import { type JobStage, jobStage, storedPause } from './engine/job-stage.ts'
import { type ChosenMigration, latestMigration } from './engine/latest-run.ts'
import { MigrationProgress } from './engine/migration-progress.ts'
import { MigrationRun } from './engine/migration-run.ts'
import type { MigrationStorage } from './engine/migration-storage.ts'
import type { MigrationJob } from './engine/migration.ts'
import type { MigrationUpdate, ProgressListener, SnapshotUpdate } from './engine/progress-update.ts'
import { SnapshotJob } from './engine/snapshot-job.ts'
import { SnapshotProgress } from './engine/snapshot-progress.ts'
import type { SnapshotStorage } from './engine/snapshot-storage.ts'
import type { Role } from './spotify/spotify-request.ts'
import { SystemClock } from './spotify/system-clock.ts'
import type { AccountTokens } from './spotify/token-storage.ts'
import { IndexedDbJobStorage } from './storage/indexed-db-job-storage.ts'
import { IndexedDbMigrationStorage } from './storage/indexed-db-migration-storage.ts'
import { IndexedDbSnapshotStorage } from './storage/indexed-db-snapshot-storage.ts'
import type { JobDatabase } from './storage/job-database.ts'

export interface SpotifyAccess extends Pick<
  JobEngineDependencies,
  'httpClient' | 'formClient' | 'clientId' | 'requestGapMilliseconds' | 'tokenStorageByRole'
> {
  signIn(role: Role): Promise<AccountTokens>
}

export class BrowserJob {
  readonly accountConnections: AccountConnections
  readonly snapshotJob: SnapshotJob
  private readonly jobDatabase: JobDatabase
  private readonly jobEngineDependencies: JobEngineDependencies
  private readonly migrationStorage: MigrationStorage
  private readonly snapshotStorage: SnapshotStorage
  private readonly snapshotProgress: SnapshotProgress

  constructor(
    jobDatabase: JobDatabase,
    spotifyAccess: SpotifyAccess,
    snapshotListener: ProgressListener<SnapshotUpdate>,
  ) {
    this.jobDatabase = jobDatabase
    this.jobEngineDependencies = {
      ...spotifyAccess,
      clock: new SystemClock(),
      random: Math.random,
      jobStorage: new IndexedDbJobStorage(jobDatabase),
    }
    this.migrationStorage = new IndexedDbMigrationStorage(jobDatabase)
    this.snapshotStorage = new IndexedDbSnapshotStorage(jobDatabase)
    this.snapshotProgress = new SnapshotProgress(this.snapshotStorage, snapshotListener)
    const jobEngine = new JobEngine(this.jobEngineDependencies, this.snapshotProgress)
    this.snapshotJob = new SnapshotJob(jobEngine, this.snapshotStorage, this.snapshotProgress)
    this.accountConnections = new AccountConnections(
      (role) => spotifyAccess.signIn(role),
      spotifyAccess.tokenStorageByRole,
      jobEngine.accountIdsReaderByRole,
    )
  }

  stage(): Promise<JobStage> {
    const { migrationStorage, snapshotStorage } = this
    const { jobStorage } = this.jobEngineDependencies
    return jobStage({ jobStorage, snapshotStorage, migrationStorage })
  }

  async storedPause(): Promise<JobPause> {
    const { clock, jobStorage, tokenStorageByRole } = this.jobEngineDependencies
    const pause = await storedPause(jobStorage, clock.now())
    const hasSignedInAgain =
      pause.state === 'sign-in-needed' &&
      (await tokenStorageByRole[pause.roles[0] ?? 'SOURCE'].tokens()) !== null
    return hasSignedInAgain ? { state: 'paused' } : pause
  }

  async reportStoppedSnapshot(): Promise<void> {
    await this.snapshotProgress.report(await this.storedPause())
  }

  async latestMigration(): Promise<ChosenMigration> {
    const migration = await latestMigration(
      await this.snapshotJob.snapshot(),
      this.migrationStorage,
    )
    if (migration === null) {
      throw new Error('the stored job has no migration')
    }
    return migration
  }

  report(job: MigrationJob): Promise<FinalReport> {
    return finalReport(job, this.migrationStorage)
  }

  async jobLibrary(): Promise<JobLibrary> {
    return jobLibrary(await this.snapshotJob.snapshot(), this.migrationStorage)
  }

  migrationRun(migrationListener: ProgressListener<MigrationUpdate>): MigrationRun {
    const migrationProgress = new MigrationProgress(this.migrationStorage, migrationListener)
    const jobEngine = new JobEngine(this.jobEngineDependencies, migrationProgress)
    return new MigrationRun(jobEngine, this.migrationStorage, migrationProgress)
  }

  discardJob(): Promise<void> {
    return this.jobDatabase.discardJob()
  }
}
