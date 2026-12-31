import { ObservedSnapshotStorage } from '../../src/engine/observed-snapshot-storage.ts'
import { SnapshotProgress } from '../../src/engine/snapshot-progress.ts'
import type { SnapshotStorage } from '../../src/engine/snapshot-storage.ts'
import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import type { SimulatedOutcome } from './outcome-lines.ts'
import type { SimulatedJob } from './simulated-job.ts'
import type { SimulatedRun } from './simulated-run.ts'

export class SimulatedSnapshot {
  private readonly simulatedJob: SimulatedJob
  private readonly snapshotStorage: SnapshotStorage
  private readonly snapshotProgress: SnapshotProgress

  constructor(simulatedJob: SimulatedJob, { jobStorages, progressListener }: SimulatedRun) {
    this.simulatedJob = simulatedJob
    this.snapshotStorage = jobStorages.snapshotStorage
    this.snapshotProgress = new SnapshotProgress(this.snapshotStorage, progressListener)
  }

  take(): Promise<SimulatedOutcome> {
    const observedStorage = new ObservedSnapshotStorage(this.snapshotStorage, this.snapshotProgress)
    return this.simulatedJob.run({
      jobProgress: this.snapshotProgress,
      attempt: ({ sourceClient, reportedJob }) =>
        reportedJob.run(({ SOURCE }) => takeSourceSnapshot(sourceClient, observedStorage, SOURCE)),
    })
  }

  result(): Promise<SourceSnapshot> {
    return sourceSnapshot(this.snapshotStorage)
  }
}
