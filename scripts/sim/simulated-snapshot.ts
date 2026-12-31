import { ObservedSnapshotStorage } from '../../src/engine/observed-snapshot-storage.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import type { ProgressListener } from '../../src/engine/progress-update.ts'
import { SnapshotProgress } from '../../src/engine/snapshot-progress.ts'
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
  private readonly snapshotProgress: SnapshotProgress

  constructor(simulatedJob: SimulatedJob, progressListener: ProgressListener) {
    this.simulatedJob = simulatedJob
    this.snapshotProgress = new SnapshotProgress(this.snapshotStorage, progressListener)
  }

  take(): Promise<JobOutcome> {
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
