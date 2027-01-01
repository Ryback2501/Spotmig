import { AccountConnections } from '../src/engine/account-connections.ts'
import { JobEngine } from '../src/engine/job-engine.ts'
import { MigrationProgress } from '../src/engine/migration-progress.ts'
import { MigrationRun } from '../src/engine/migration-run.ts'
import type { ProgressUpdate } from '../src/engine/progress-update.ts'
import { SnapshotJob } from '../src/engine/snapshot-job.ts'
import { SnapshotProgress } from '../src/engine/snapshot-progress.ts'
import { type DemoHistory, NO_HISTORY } from '../src/fake/demo-storage.ts'
import { DEMO_CLIENT_ID, type DemoOptions, DemoSpotify } from '../src/fake/demo-spotify.ts'
import type { Role } from '../src/spotify/spotify-request.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { MemoryTokenStorage } from '../src/storage/memory-token-storage.ts'
import { ClosingHttpClient } from './closing-http-client.ts'
import { MemoryDemoStorage } from './memory-demo-storage.ts'
import { ScheduledClock } from './scheduled-clock.ts'

export function newStoredDemo() {
  return {
    clock: new ScheduledClock(),
    jobStorage: new MemoryJobStorage(),
    snapshotStorage: new MemorySnapshotStorage(),
    migrationStorage: new MemoryMigrationStorage(),
    demoStorage: new MemoryDemoStorage(),
  }
}

export type StoredDemo = ReturnType<typeof newStoredDemo>

interface DemoOpening {
  readonly storedDemo: StoredDemo
  readonly history: DemoHistory
  readonly requestCount: number
}

function newOpening(): DemoOpening {
  return { storedDemo: newStoredDemo(), history: NO_HISTORY, requestCount: Infinity }
}

export function demoParts(
  options: Partial<DemoOptions> = {},
  { storedDemo, history, requestCount }: DemoOpening = newOpening(),
) {
  const { clock, jobStorage, snapshotStorage, migrationStorage, demoStorage } = storedDemo
  const demoOptions = { problem: null, libraryName: null, ...options }
  const demoSpotify = new DemoSpotify(clock, demoOptions, { demoStorage, history })
  const tokenStorageByRole = {
    SOURCE: new MemoryTokenStorage('SOURCE', null),
    DESTINATION: new MemoryTokenStorage('DESTINATION', null),
  }
  const updates: ProgressUpdate[] = []
  const snapshotProgress = new SnapshotProgress(snapshotStorage, (update) => updates.push(update))
  const dependencies = {
    httpClient: new ClosingHttpClient(demoSpotify.httpClient, requestCount),
    formClient: demoSpotify.formClient,
    clientId: DEMO_CLIENT_ID,
    requestGapMilliseconds: demoSpotify.requestGapMilliseconds,
    clock,
    random: () => 0.5,
    tokenStorageByRole,
    jobStorage,
  }
  const jobEngine = new JobEngine(dependencies, snapshotProgress)
  const signIn = (role: Role) => Promise.resolve(demoSpotify.signIn(role))
  const { accountIdsReaderByRole, singleTryReaderByRole } = jobEngine
  const accountConnections = new AccountConnections(
    signIn,
    tokenStorageByRole,
    accountIdsReaderByRole,
  )
  const singleTryConnections = new AccountConnections(
    signIn,
    tokenStorageByRole,
    singleTryReaderByRole,
  )
  const snapshotJob = new SnapshotJob(jobEngine, snapshotStorage, snapshotProgress)
  const migrationProgress = new MigrationProgress(migrationStorage, (update) =>
    updates.push(update),
  )
  const migrationRun = new MigrationRun(
    new JobEngine(dependencies, migrationProgress),
    migrationStorage,
    migrationProgress,
  )
  return {
    storedDemo,
    clock,
    demoSpotify,
    tokenStorageByRole,
    updates,
    accountConnections,
    singleTryConnections,
    snapshotJob,
    migrationStorage,
    migrationRun,
  }
}
