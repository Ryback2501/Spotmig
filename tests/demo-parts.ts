import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { AccountConnections } from '../src/engine/account-connections.ts'
import { JobEngine } from '../src/engine/job-engine.ts'
import type { ProgressUpdate } from '../src/engine/progress-update.ts'
import { SnapshotJob } from '../src/engine/snapshot-job.ts'
import { SnapshotProgress } from '../src/engine/snapshot-progress.ts'
import { DEMO_CLIENT_ID, type DemoProblem, DemoSpotify } from '../src/fake/demo-spotify.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { MemoryTokenStorage } from '../src/storage/memory-token-storage.ts'

export function demoParts(problem: DemoProblem | null = null) {
  const clock = new SimulatedClock()
  const demoSpotify = new DemoSpotify(clock, problem)
  const tokenStorageByRole = {
    SOURCE: new MemoryTokenStorage('SOURCE', null),
    DESTINATION: new MemoryTokenStorage('DESTINATION', null),
  }
  const updates: ProgressUpdate[] = []
  const snapshotStorage = new MemorySnapshotStorage()
  const snapshotProgress = new SnapshotProgress(snapshotStorage, (update) => updates.push(update))
  const jobEngine = new JobEngine(
    {
      httpClient: demoSpotify.httpClient,
      formClient: demoSpotify.formClient,
      clientId: DEMO_CLIENT_ID,
      clock,
      random: () => 0.5,
      tokenStorageByRole,
      jobStorage: new MemoryJobStorage(),
    },
    snapshotProgress,
  )
  const accountConnections = new AccountConnections(
    (role) => Promise.resolve(demoSpotify.signIn(role)),
    tokenStorageByRole,
    jobEngine.accountIdsReaderByRole,
  )
  const snapshotJob = new SnapshotJob(jobEngine, snapshotStorage, snapshotProgress)
  return { clock, demoSpotify, tokenStorageByRole, updates, accountConnections, snapshotJob }
}
