import { AccountConnections } from '../src/engine/account-connections.ts'
import { JobEngine } from '../src/engine/job-engine.ts'
import { MigrationProgress } from '../src/engine/migration-progress.ts'
import { MigrationRun } from '../src/engine/migration-run.ts'
import type { ProgressUpdate } from '../src/engine/progress-update.ts'
import { SnapshotJob } from '../src/engine/snapshot-job.ts'
import { SnapshotProgress } from '../src/engine/snapshot-progress.ts'
import { DEMO_CLIENT_ID, type DemoOptions, DemoSpotify } from '../src/fake/demo-spotify.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { MemoryTokenStorage } from '../src/storage/memory-token-storage.ts'
import { ScheduledClock } from './scheduled-clock.ts'

export function demoParts(options: Partial<DemoOptions> = {}) {
  const clock = new ScheduledClock()
  const demoSpotify = new DemoSpotify(clock, { problem: null, libraryName: null, ...options })
  const tokenStorageByRole = {
    SOURCE: new MemoryTokenStorage('SOURCE', null),
    DESTINATION: new MemoryTokenStorage('DESTINATION', null),
  }
  const updates: ProgressUpdate[] = []
  const snapshotStorage = new MemorySnapshotStorage()
  const snapshotProgress = new SnapshotProgress(snapshotStorage, (update) => updates.push(update))
  const dependencies = {
    httpClient: demoSpotify.httpClient,
    formClient: demoSpotify.formClient,
    clientId: DEMO_CLIENT_ID,
    requestGapMilliseconds: demoSpotify.requestGapMilliseconds,
    clock,
    random: () => 0.5,
    tokenStorageByRole,
    jobStorage: new MemoryJobStorage(),
  }
  const jobEngine = new JobEngine(dependencies, snapshotProgress)
  const accountConnections = new AccountConnections(
    (role) => Promise.resolve(demoSpotify.signIn(role)),
    tokenStorageByRole,
    jobEngine.accountIdsReaderByRole,
  )
  const snapshotJob = new SnapshotJob(jobEngine, snapshotStorage, snapshotProgress)
  const migrationStorage = new MemoryMigrationStorage()
  const migrationProgress = new MigrationProgress(migrationStorage, (update) =>
    updates.push(update),
  )
  const migrationRun = new MigrationRun(
    new JobEngine(dependencies, migrationProgress),
    migrationStorage,
    migrationProgress,
  )
  return {
    clock,
    demoSpotify,
    tokenStorageByRole,
    updates,
    accountConnections,
    snapshotJob,
    migrationStorage,
    migrationRun,
  }
}
