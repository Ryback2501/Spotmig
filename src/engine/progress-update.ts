import type { JobState } from './job-state.ts'
import type { JobStep } from './job-step.ts'
import type { Figures } from './progress-figures.ts'
import type { Playlist, ReadCategoryName } from './snapshot-storage.ts'

export interface MigrationUpdate {
  readonly phase: 'migration'
  readonly state: JobState
  readonly jobFigures: Figures
  readonly steps: readonly JobStep[]
  readonly step: JobStep | null
}

export type SnapshotPart =
  | { readonly kind: 'playlist'; readonly playlist: Playlist }
  | { readonly kind: 'category'; readonly name: ReadCategoryName }

export interface SnapshotUpdate {
  readonly phase: 'snapshot'
  readonly state: JobState
  readonly readParts: readonly SnapshotPart[]
  readonly totalCount: number | null
}

export type ProgressUpdate = MigrationUpdate | SnapshotUpdate

export type ProgressListener<Update extends ProgressUpdate = ProgressUpdate> = (
  update: Update,
) => void
