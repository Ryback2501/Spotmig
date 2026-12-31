import { type Figures, percentage, percentageOf } from '../../src/engine/progress-figures.ts'
import type { JobState } from '../../src/engine/job-state.ts'
import type { JobStep, StepContainer } from '../../src/engine/job-step.ts'
import type {
  MigrationUpdate,
  ProgressUpdate,
  SnapshotUpdate,
} from '../../src/engine/progress-update.ts'
import { stateText } from './outcome-lines.ts'
import { CATEGORY_LABELS } from './snapshot-lines.ts'

function containerName(container: StepContainer): string {
  return container.kind === 'category' ? CATEGORY_LABELS[container.name] : container.name
}

function endText(figures: Figures): string {
  return `of ${figures.totalCount} · ${percentage(figures)}%`
}

function stepLine({ container, figures }: JobStep): string {
  const { migratedCount, skippedCount, failedCount } = figures
  const failedText = failedCount === 0 ? '' : `, ${failedCount} failed`
  const counts = `${migratedCount} migrated, ${skippedCount} skipped${failedText}`
  return `${containerName(container)}: ${counts} ${endText(figures)}`
}

function jobLine({ state, jobFigures }: MigrationUpdate): string {
  const { migratedCount, skippedCount, failedCount } = jobFigures
  const counts = `${migratedCount} migrated, ${skippedCount} skipped, ${failedCount} failed`
  return `${counts} ${endText(jobFigures)} · ${stateText(state)}`
}

function snapshotStateText(jobState: JobState): string {
  return jobState.state === 'running' ? '' : ` · ${stateText(jobState)}`
}

function snapshotLine({ state, readParts, totalCount }: SnapshotUpdate): string {
  const readCount = readParts.length
  const counts =
    totalCount === null
      ? `${readCount} read, total not known yet`
      : `${readCount} of ${totalCount} · ${percentageOf(readCount, totalCount)}%`
  return `Snapshot: ${counts}${snapshotStateText(state)}`
}

export function progressLines(update: ProgressUpdate): readonly string[] {
  if (update.phase === 'migration') {
    const { step } = update
    return step === null ? [jobLine(update)] : [stepLine(step), jobLine(update)]
  }
  return update.state.state === 'finished' ? [] : [snapshotLine(update)]
}
