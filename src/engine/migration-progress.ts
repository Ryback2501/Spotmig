import type { JobState } from './job-state.ts'
import { isSameContainer, type JobStep, unprocessedSteps } from './job-step.ts'
import type { MigrationJob } from './migration.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { processedCount, totalFigures } from './progress-figures.ts'
import type { MigrationUpdate, ProgressListener } from './progress-update.ts'
import type { JobProgress } from './reported-job.ts'
import type { CategoryName } from './source-snapshot.ts'
import { storedStep } from './step-figures.ts'

function hasSameProgress(one: JobStep, other: JobStep): boolean {
  return (
    one.isProcessed === other.isProcessed &&
    one.figures.migratedCount === other.figures.migratedCount &&
    one.figures.skippedCount === other.figures.skippedCount &&
    one.figures.failedCount === other.figures.failedCount
  )
}

export class MigrationProgress implements JobProgress {
  private readonly migrationStorage: MigrationStorage
  private readonly progressListener: ProgressListener<MigrationUpdate>
  private latestSteps: readonly JobStep[] = []

  constructor(
    migrationStorage: MigrationStorage,
    progressListener: ProgressListener<MigrationUpdate>,
  ) {
    this.migrationStorage = migrationStorage
    this.progressListener = progressListener
  }

  async start(job: MigrationJob): Promise<void> {
    await this.migrationStorage.saveJobSteps(await this.firstSteps(job))
  }

  async startRetry(retryableJob: MigrationJob): Promise<void> {
    await this.migrationStorage.saveJobSteps(await this.retrySteps(retryableJob))
  }

  async firstSteps(job: MigrationJob): Promise<readonly JobStep[]> {
    const steps = await Promise.all(
      unprocessedSteps(job).map((step) => storedStep(step, this.migrationStorage)),
    )
    return steps.filter(({ isProcessed }) => !isProcessed)
  }

  async retrySteps(retryableJob: MigrationJob): Promise<readonly JobStep[]> {
    const steps = await this.migrationStorage.jobSteps()
    const earlierJobSteps = unprocessedSteps(retryableJob).filter(
      ({ container }) => !steps.some((step) => isSameContainer(step.container, container)),
    )
    return [...steps, ...earlierJobSteps]
  }

  async report(state: JobState): Promise<void> {
    if (state.state === 'paused-storage') {
      this.publish(state, this.latestSteps, null)
      return
    }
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
    if (hasNothingToCount || !hasSameProgress(step, earlierStep)) {
      const currentSteps = steps.with(index, step)
      await this.migrationStorage.saveJobSteps(currentSteps)
      this.publish({ state: 'running' }, currentSteps, step)
    }
  }

  private async currentStep(step: JobStep): Promise<JobStep> {
    const { figures, isProcessed } = await storedStep(step, this.migrationStorage)
    const goesBackwards = processedCount(figures) < processedCount(step.figures)
    return { ...step, isProcessed, figures: goesBackwards ? step.figures : figures }
  }

  private publish(state: JobState, steps: readonly JobStep[], step: JobStep | null): void {
    this.latestSteps = steps
    const jobFigures = totalFigures(steps.map(({ figures }) => figures))
    this.progressListener({ phase: 'migration', state, jobFigures, steps, step })
  }
}
