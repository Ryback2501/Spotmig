import type { JobPause } from './job-pause.ts'
import type { JobStorage } from './job-storage.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { isSnapshotComplete } from './snapshot-progress.ts'
import type { SnapshotStorage } from './snapshot-storage.ts'

export type JobStage =
  'not-started' | 'newer-version' | 'snapshot' | 'review' | 'migration' | 'result'

interface JobStorages {
  readonly jobStorage: JobStorage
  readonly snapshotStorage: SnapshotStorage
  readonly migrationStorage: MigrationStorage
}

export async function isJobStored(jobStorage: JobStorage): Promise<boolean> {
  return (
    (await jobStorage.isSavedByNewerVersion()) || (await jobStorage.accountProfileByRole()) !== null
  )
}

export async function jobStage({
  jobStorage,
  snapshotStorage,
  migrationStorage,
}: JobStorages): Promise<JobStage> {
  if (await jobStorage.isSavedByNewerVersion()) {
    return 'newer-version'
  }
  if (!(await isJobStored(jobStorage))) {
    return 'not-started'
  }
  const latestRun = await migrationStorage.latestRun()
  if (latestRun !== null) {
    return latestRun.hasEnded ? 'result' : 'migration'
  }
  return (await isSnapshotComplete(snapshotStorage)) ? 'review' : 'snapshot'
}

export async function storedPause(jobStorage: JobStorage, now: number): Promise<JobPause> {
  const pause = await jobStorage.pause()
  if (pause !== null) {
    return pause
  }
  const wait = await jobStorage.wait()
  return wait !== null && wait.reason === 'rate-limit' && now < wait.end
    ? { state: 'paused-rate-limit', notBefore: wait.end }
    : { state: 'paused' }
}
