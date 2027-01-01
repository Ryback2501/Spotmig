import { AccountConnections } from './engine/account-connections.ts'
import { type JobLibrary, jobLibrary } from './engine/job-library.ts'
import { JobEngine, type JobEngineDependencies } from './engine/job-engine.ts'
import { MigrationProgress } from './engine/migration-progress.ts'
import { MigrationRun } from './engine/migration-run.ts'
import type { MigrationStorage } from './engine/migration-storage.ts'
import type { MigrationUpdate, ProgressListener, SnapshotUpdate } from './engine/progress-update.ts'
import { SnapshotJob } from './engine/snapshot-job.ts'
import { SnapshotProgress } from './engine/snapshot-progress.ts'
import { DEMO_CLIENT_ID, type DemoOptions, DemoSpotify } from './fake/demo-spotify.ts'
import { SystemClock } from './spotify/system-clock.ts'
import { IndexedDbJobStorage } from './storage/indexed-db-job-storage.ts'
import { IndexedDbMigrationStorage } from './storage/indexed-db-migration-storage.ts'
import { IndexedDbSnapshotStorage } from './storage/indexed-db-snapshot-storage.ts'
import type { JobDatabase } from './storage/job-database.ts'
import { MemoryTokenStorage } from './storage/memory-token-storage.ts'

export class DemoEngine {
  readonly accountConnections: AccountConnections
  readonly snapshotJob: SnapshotJob
  private readonly jobDatabase: JobDatabase
  private readonly demoSpotify: DemoSpotify
  private readonly jobEngineDependencies: JobEngineDependencies
  private readonly migrationStorage: MigrationStorage

  constructor(
    jobDatabase: JobDatabase,
    options: DemoOptions,
    snapshotListener: ProgressListener<SnapshotUpdate>,
  ) {
    this.jobDatabase = jobDatabase
    const clock = new SystemClock()
    this.demoSpotify = new DemoSpotify(clock, options)
    const tokenStorageByRole = {
      SOURCE: new MemoryTokenStorage('SOURCE', null),
      DESTINATION: new MemoryTokenStorage('DESTINATION', null),
    }
    this.jobEngineDependencies = {
      httpClient: this.demoSpotify.httpClient,
      formClient: this.demoSpotify.formClient,
      clientId: DEMO_CLIENT_ID,
      requestGapMilliseconds: this.demoSpotify.requestGapMilliseconds,
      clock,
      random: Math.random,
      tokenStorageByRole,
      jobStorage: new IndexedDbJobStorage(jobDatabase),
    }
    this.migrationStorage = new IndexedDbMigrationStorage(jobDatabase)
    const snapshotStorage = new IndexedDbSnapshotStorage(jobDatabase)
    const snapshotProgress = new SnapshotProgress(snapshotStorage, snapshotListener)
    const jobEngine = new JobEngine(this.jobEngineDependencies, snapshotProgress)
    this.snapshotJob = new SnapshotJob(jobEngine, snapshotStorage, snapshotProgress)
    this.accountConnections = new AccountConnections(
      (role) => Promise.resolve(this.demoSpotify.signIn(role)),
      tokenStorageByRole,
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

  acceptRefusedItems(): void {
    this.demoSpotify.acceptRefusedItems()
  }

  endProblem(): void {
    this.demoSpotify.endProblem()
  }
}
