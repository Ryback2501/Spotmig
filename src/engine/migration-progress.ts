import type { JobState } from './job-state.ts'
import { isSameContainer, type JobStep, unprocessedSteps } from './job-step.ts'
import type { MigrationJob } from './migration.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { MigrationObserver } from './observed-migration-storage.ts'
import { processedCount, totalFigures } from './progress-figures.ts'
import type { ProgressListener } from './progress-update.ts'
import type { JobProgress } from './reported-job.ts'
import type { CategoryName } from './source-snapshot.ts'
import { isStepProcessed, storedFigures } from './step-figures.ts'

function hasSameFigures(one: JobStep, other: JobStep): boolean {
  return (
    one.figures.migratedCount === other.figures.migratedCount &&
    one.figures.skippedCount === other.figures.skippedCount &&
    one.figures.failedCount === other.figures.failedCount
  )
}

export class MigrationProgress implements JobProgress, MigrationObserver {
  private readonly migrationStorage: MigrationStorage
  private readonly progressListener: ProgressListener

  constructor(migrationStorage: MigrationStorage, progressListener: ProgressListener) {
    this.migrationStorage = migrationStorage
    this.progressListener = progressListener
  }

  async start(job: MigrationJob): Promise<void> {
    const steps = unprocessedSteps(job)
    const areProcessed = await Promise.all(
      steps.map((step) => isStepProcessed(step, this.migrationStorage)),
    )
    await this.migrationStorage.saveJobSteps(steps.filter((_step, index) => !areProcessed[index]))
  }

  async startRetry(retryableJob: MigrationJob): Promise<void> {
    const steps = await this.migrationStorage.jobSteps()
    const earlierJobSteps = unprocessedSteps(retryableJob).filter(
      ({ container }) => !steps.some((step) => isSameContainer(step.container, container)),
    )
    await this.migrationStorage.saveJobSteps([...steps, ...earlierJobSteps])
  }

  async report(state: JobState): Promise<void> {
    const storedSteps = await this.migrationStorage.jobSteps()
    const steps = await Promise.all(storedSteps.map((step) => this.currentStep(step)))
    await this.migrationStorage.saveJobSteps(steps)
    this.publish(state, steps, null)
  }

  playlistChanged(sourcePlaylistId: string): Promise<void> {
    return this.stepChanged(
      ({ container }) => container.kind === 'playlist' && container.id === sourcePlaylistId,
    )
  }

  categoryChanged(category: CategoryName): Promise<void> {
    return this.stepChanged(
      ({ container }) => container.kind === 'category' && container.name === category,
    )
  }

  private async stepChanged(isChanged: (step: JobStep) => boolean): Promise<void> {
    const steps = await this.migrationStorage.jobSteps()
    const index = steps.findIndex(isChanged)
    const earlierStep = steps[index]
    if (earlierStep === undefined) {
      return
    }
    const step = await this.currentStep(earlierStep)
    const hasNothingToCount = step.figures.totalCount === 0
    if (hasNothingToCount || !hasSameFigures(step, earlierStep)) {
      const currentSteps = steps.with(index, step)
      await this.migrationStorage.saveJobSteps(currentSteps)
      this.publish({ state: 'running' }, currentSteps, step)
    }
  }

  private async currentStep(step: JobStep): Promise<JobStep> {
    const figures = await storedFigures(step, this.migrationStorage)
    const goesBackwards = processedCount(figures) < processedCount(step.figures)
    return goesBackwards ? step : { ...step, figures }
  }

  private publish(state: JobState, steps: readonly JobStep[], step: JobStep | null): void {
    const job = totalFigures(steps.map(({ figures }) => figures))
    this.progressListener({ phase: 'migration', state, job, step })
  }
}
