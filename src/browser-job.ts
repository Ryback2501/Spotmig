import { AccountConnections } from './engine/account-connections.ts'
import { JobEngine, type JobEngineDependencies } from './engine/job-engine.ts'
import { type JobLibrary, jobLibrary } from './engine/job-library.ts'
import { MigrationProgress } from './engine/migration-progress.ts'
import { MigrationRun } from './engine/migration-run.ts'
import type { MigrationStorage } from './engine/migration-storage.ts'
import type { MigrationUpdate, ProgressListener, SnapshotUpdate } from './engine/progress-update.ts'
import { SnapshotJob } from './engine/snapshot-job.ts'
import { SnapshotProgress } from './engine/snapshot-progress.ts'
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
    const snapshotStorage = new IndexedDbSnapshotStorage(jobDatabase)
    const snapshotProgress = new SnapshotProgress(snapshotStorage, snapshotListener)
    const jobEngine = new JobEngine(this.jobEngineDependencies, snapshotProgress)
    this.snapshotJob = new SnapshotJob(jobEngine, snapshotStorage, snapshotProgress)
    this.accountConnections = new AccountConnections(
      (role) => spotifyAccess.signIn(role),
      spotifyAccess.tokenStorageByRole,
      jobEngine.accountIdsReaderByRole,
    )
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
