import { AccountConnections } from './engine/account-connections.ts'
import { JobEngine } from './engine/job-engine.ts'
import { MigrationProgress } from './engine/migration-progress.ts'
import { MigrationRun } from './engine/migration-run.ts'
import type { ProgressListener } from './engine/progress-update.ts'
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
  readonly migrationRun: MigrationRun

  constructor(jobDatabase: JobDatabase, options: DemoOptions, progressListener: ProgressListener) {
    const clock = new SystemClock()
    const demoSpotify = new DemoSpotify(clock, options)
    const tokenStorageByRole = {
      SOURCE: new MemoryTokenStorage('SOURCE', null),
      DESTINATION: new MemoryTokenStorage('DESTINATION', null),
    }
    const snapshotStorage = new IndexedDbSnapshotStorage(jobDatabase)
    const snapshotProgress = new SnapshotProgress(snapshotStorage, progressListener)
    const dependencies = {
      httpClient: demoSpotify.httpClient,
      formClient: demoSpotify.formClient,
      clientId: DEMO_CLIENT_ID,
      requestGapMilliseconds: demoSpotify.requestGapMilliseconds,
      clock,
      random: Math.random,
      tokenStorageByRole,
      jobStorage: new IndexedDbJobStorage(jobDatabase),
    }
    const jobEngine = new JobEngine(dependencies, snapshotProgress)
    this.snapshotJob = new SnapshotJob(jobEngine, snapshotStorage, snapshotProgress)
    this.accountConnections = new AccountConnections(
      (role) => Promise.resolve(demoSpotify.signIn(role)),
      tokenStorageByRole,
      jobEngine.accountIdsReaderByRole,
    )
    const migrationStorage = new IndexedDbMigrationStorage(jobDatabase)
    const migrationProgress = new MigrationProgress(migrationStorage, progressListener)
    this.migrationRun = new MigrationRun(
      new JobEngine(dependencies, migrationProgress),
      migrationStorage,
      migrationProgress,
    )
  }
}
