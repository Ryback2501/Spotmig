import type { JobEngine } from './job-engine.ts'
import { ObservedSnapshotStorage } from './observed-snapshot-storage.ts'
import type { JobOutcome } from './pausable-job.ts'
import type { SnapshotProgress } from './snapshot-progress.ts'
import type { SnapshotStorage } from './snapshot-storage.ts'
import { sourceSnapshot, type SourceSnapshot, takeSourceSnapshot } from './source-snapshot.ts'

export class SnapshotJob {
  private readonly jobEngine: JobEngine
  private readonly snapshotStorage: SnapshotStorage
  private readonly observedStorage: ObservedSnapshotStorage

  constructor(
    jobEngine: JobEngine,
    snapshotStorage: SnapshotStorage,
    snapshotProgress: SnapshotProgress,
  ) {
    this.jobEngine = jobEngine
    this.snapshotStorage = snapshotStorage
    this.observedStorage = new ObservedSnapshotStorage(snapshotStorage, snapshotProgress)
  }

  run(): Promise<JobOutcome> {
    return this.jobEngine.run(({ SOURCE }) =>
      takeSourceSnapshot(this.jobEngine.sourceClient, this.observedStorage, SOURCE),
    )
  }

  pause(): void {
    this.jobEngine.pause()
  }

  snapshot(): Promise<SourceSnapshot> {
    return sourceSnapshot(this.snapshotStorage)
  }
}
