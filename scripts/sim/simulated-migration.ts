import { type EditChoice, EditedPlaylists } from '../../src/engine/edited-playlists.ts'
import { finalReport } from '../../src/engine/final-report.ts'
import type { LikedOrder } from '../../src/engine/library-migration.ts'
import { type MigrationParts, migrationParts } from '../../src/engine/migration-parts.ts'
import { MigrationProgress } from '../../src/engine/migration-progress.ts'
import type { MigrationJob } from '../../src/engine/migration.ts'
import type { MigrationStorage } from '../../src/engine/migration-storage.ts'
import { ObservedMigrationStorage } from '../../src/engine/observed-migration-storage.ts'
import { UserPause } from '../../src/spotify/user-pause.ts'
import type { DestinationChange } from './destination-changes.ts'
import type { SimulatedOutcome } from './outcome-lines.ts'
import { newLines, processedLines, processedWork } from './processed-work.ts'
import { type ReportOptions, writeReport } from './report-options.ts'
import type { RetryOptions } from './retry-options.ts'
import { type SimulatedEngine, simulatedEngine } from './simulated-engine.ts'
import type { SimulatedJob } from './simulated-job.ts'
import type { SimulatedRun } from './simulated-run.ts'

interface MigrationChoices {
  readonly likedOrder: LikedOrder
  readonly editChoice?: EditChoice | undefined
  readonly retryOptions?: RetryOptions
  readonly reportOptions?: ReportOptions
  readonly changeWhileInterrupted?: DestinationChange | undefined
}

type JobRun = (parts: MigrationParts) => Promise<void>

function waitsForChoice(outcome: SimulatedOutcome): boolean {
  return outcome.status === 'paused' && outcome.pause.state === 'waiting-for-choice'
}

export class SimulatedMigration {
  private readonly simulatedRun: SimulatedRun
  private readonly simulatedJob: SimulatedJob
  private readonly migrationChoices: MigrationChoices
  private readonly migrationStorage: MigrationStorage
  private readonly editedPlaylists: EditedPlaylists
  private readonly migrationProgress: MigrationProgress

  constructor(
    simulatedRun: SimulatedRun,
    simulatedJob: SimulatedJob,
    migrationChoices: MigrationChoices,
  ) {
    this.simulatedRun = simulatedRun
    this.migrationStorage = simulatedRun.jobStorages.migrationStorage
    this.editedPlaylists = new EditedPlaylists(this.migrationStorage)
    this.migrationProgress = new MigrationProgress(
      this.migrationStorage,
      simulatedRun.progressListener,
    )
    this.simulatedJob = simulatedJob
    this.migrationChoices = migrationChoices
  }

  async run(jobs: readonly MigrationJob[]): Promise<SimulatedOutcome> {
    for (const job of jobs) {
      const outcome = await this.migrate(job)
      if (outcome.status !== 'finished') {
        return outcome
      }
    }
    const lastJob = jobs.at(-1)
    const { retryOptions } = this.migrationChoices
    return lastJob !== undefined && retryOptions?.retriesFailedItems === true
      ? this.retry(lastJob, retryOptions)
      : { status: 'finished' }
  }

  private async migrate(job: MigrationJob): Promise<SimulatedOutcome> {
    const { print } = this.simulatedRun
    const { likedOrder } = this.migrationChoices
    await this.migrationProgress.start(job)
    const earlierWork = await processedWork(job, this.migrationStorage)
    const outcome = await this.runWithChoices(job, ({ migration }) =>
      migration.run(job, likedOrder),
    )
    const lines = await newLines(job, earlierWork, this.migrationStorage)
    lines.forEach(print)
    if (outcome.status === 'finished' && lines.length === 0) {
      print('Nothing to migrate')
    }
    await this.report(job, outcome)
    return outcome
  }

  private async retry(
    job: MigrationJob,
    { acceptsOnRetry }: RetryOptions,
  ): Promise<SimulatedOutcome> {
    const { spotify, print } = this.simulatedRun
    const { likedOrder } = this.migrationChoices
    spotify.runPhase.startRetry()
    if (acceptsOnRetry) {
      spotify.fakeSpotify.acceptRefusedItems()
    }
    const engine = simulatedEngine(this.simulatedRun, new UserPause(), this.migrationProgress)
    const { failedItemsRetry } = this.partsWith(engine)
    const retryableJob = await failedItemsRetry.retryableJob(job)
    if (retryableJob.playlists.length + retryableJob.categories.length === 0) {
      print('Nothing to retry')
      return { status: 'finished' }
    }
    await this.migrationProgress.startRetry(retryableJob)
    const outcome = await this.runWithChoices(job, (parts) =>
      parts.failedItemsRetry.run(job, likedOrder),
    )
    const lines = await processedLines(retryableJob, this.migrationStorage)
    lines.forEach(print)
    await this.report(job, outcome)
    return outcome
  }

  private async report(job: MigrationJob, outcome: SimulatedOutcome): Promise<void> {
    const { reportOptions } = this.migrationChoices
    if (reportOptions !== undefined && outcome.status === 'finished') {
      const report = await finalReport(job, this.migrationStorage)
      await writeReport(report, reportOptions, this.simulatedRun.print)
    }
  }

  private async runWithChoices(job: MigrationJob, jobRun: JobRun): Promise<SimulatedOutcome> {
    const { editChoice } = this.migrationChoices
    let outcome = await this.runResumably(jobRun)
    while (editChoice !== undefined && waitsForChoice(outcome)) {
      await this.choose(editChoice, job)
      outcome = await this.runResumably(jobRun)
    }
    return outcome
  }

  private async choose(editChoice: EditChoice, { playlists }: MigrationJob): Promise<void> {
    for (const playlist of await this.editedPlaylists.waitingPlaylists(playlists)) {
      await (editChoice === 'skip'
        ? this.editedPlaylists.skip(playlist)
        : this.editedPlaylists.copyAgain(playlist))
    }
  }

  private runResumably(jobRun: JobRun): Promise<SimulatedOutcome> {
    return this.simulatedJob.run({
      jobProgress: this.migrationProgress,
      attempt: (engine) => engine.reportedJob.run(() => jobRun(this.partsWith(engine))),
      whileInterrupted: () => {
        this.changeDestination()
      },
    })
  }

  private changeDestination(): void {
    const { changeWhileInterrupted } = this.migrationChoices
    if (changeWhileInterrupted !== undefined) {
      const { playlistName, entriesChange } = changeWhileInterrupted
      this.simulatedRun.spotify.fakeSpotify.editDestination(playlistName, entriesChange)
    }
  }

  private partsWith(engine: SimulatedEngine): MigrationParts {
    const observedStorage = new ObservedMigrationStorage(
      this.migrationStorage,
      this.migrationProgress,
    )
    return migrationParts(engine, observedStorage, this.editedPlaylists)
  }
}
