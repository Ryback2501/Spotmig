import type { JobState } from './job-state.ts'
import type { JobStep } from './job-step.ts'
import type { Figures } from './progress-figures.ts'

export interface MigrationUpdate {
  readonly phase: 'migration'
  readonly state: JobState
  readonly jobFigures: Figures
  readonly step: JobStep | null
}

export interface SnapshotUpdate {
  readonly phase: 'snapshot'
  readonly state: JobState
  readonly readCount: number
  readonly totalCount: number | null
}

export type ProgressUpdate = MigrationUpdate | SnapshotUpdate

export type ProgressListener = (update: ProgressUpdate) => void
