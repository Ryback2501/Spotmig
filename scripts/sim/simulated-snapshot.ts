import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import type { SimulatedJob } from './simulated-job.ts'

export class SimulatedSnapshot {
  private readonly simulatedJob: SimulatedJob
  private readonly snapshotStorage = new MemorySnapshotStorage()

  constructor(simulatedJob: SimulatedJob) {
    this.simulatedJob = simulatedJob
  }

  take(): Promise<JobOutcome> {
    return this.simulatedJob.run({
      attempt: ({ sourceClient, pausableJob }) =>
        pausableJob.run(({ SOURCE }) =>
          takeSourceSnapshot(sourceClient, this.snapshotStorage, SOURCE),
        ),
    })
  }

  result(): Promise<SourceSnapshot> {
    return sourceSnapshot(this.snapshotStorage)
  }
}
