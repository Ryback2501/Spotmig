import type { BrowserJob } from './browser-job.ts'
import type { FinalReport } from './engine/final-report.ts'
import { hasUnprocessedItems } from './engine/job-library.ts'
import type { ChosenMigration } from './engine/latest-run.ts'
import type { MigrationRun } from './engine/migration-run.ts'
import type { JobOutcome } from './engine/pausable-job.ts'
import type { StopCheck } from './engine/stopped-job.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import type { JobControl } from './job-control.ts'
import { MigrationScreen } from './ui/migration-screen.ts'
import type { Page } from './ui/page.ts'
import { ResultScreen } from './ui/result-screen.ts'

interface MigrationFlowSettings {
  readonly browserJob: BrowserJob
  readonly jobControl: JobControl
  openReview(): Promise<void>
  startNewJob(): Promise<void>
  onResume?(): void
  onRetry?(): void
}

interface ShownMigration {
  readonly migrationRun: MigrationRun
  readonly migrationScreen: MigrationScreen
  resume(): Promise<void>
  showEnd(pendingOutcome: Promise<JobOutcome>): Promise<void>
}

export class MigrationFlow {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly settings: MigrationFlowSettings

  constructor(page: Page, pageLanguage: PageLanguage, settings: MigrationFlowSettings) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.settings = settings
  }

  migrate(chosenMigration: ChosenMigration): Promise<void> {
    const { job, likedOrder } = chosenMigration
    const { migrationRun, showEnd } = this.showMigration(chosenMigration)
    return showEnd(migrationRun.run(job, likedOrder))
  }

  async showStop({ pause, notices, goesOn }: StopCheck): Promise<void> {
    const latestMigration = await this.settings.browserJob.latestMigration()
    const { migrationRun, migrationScreen, resume } = this.showMigration(latestMigration)
    if (goesOn) {
      await resume()
      return
    }
    await migrationRun.reportState(pause)
    migrationScreen.explain(notices)
  }

  async showLatestResult(): Promise<void> {
    const { browserJob } = this.settings
    const latestMigration = await browserJob.latestMigration()
    await this.showResult(await browserJob.report(latestMigration.job), latestMigration)
  }

  private retry(chosenMigration: ChosenMigration): Promise<void> {
    const { job, likedOrder } = chosenMigration
    this.settings.onRetry?.()
    const { migrationRun, showEnd } = this.showMigration(chosenMigration)
    return showEnd(migrationRun.retry(job, likedOrder))
  }

  private showMigration(chosenMigration: ChosenMigration): ShownMigration {
    const { job, likedOrder } = chosenMigration
    const { browserJob, jobControl, onResume } = this.settings
    const migrationRun = browserJob.migrationRun((update) => {
      migrationScreen.showUpdate(update)
    })
    const showEnd = async (pendingOutcome: Promise<JobOutcome>): Promise<void> => {
      const { status } = await jobControl.waitForOutcome('migration', pendingOutcome)
      if (status === 'finished') {
        await this.showResult(await browserJob.report(job), chosenMigration)
      }
    }
    const resume = (): Promise<void> => {
      onResume?.()
      return showEnd(migrationRun.resume(job, likedOrder))
    }
    const jobActions = jobControl.actions({
      pause: () => {
        migrationRun.pause()
      },
      resume,
    })
    const migrationScreen = new MigrationScreen(this.pageLanguage, jobActions)
    this.page.show('migrate', migrationScreen.element)
    return { migrationRun, migrationScreen, resume, showEnd }
  }

  private async showResult(report: FinalReport, chosenMigration: ChosenMigration): Promise<void> {
    const { browserJob, openReview, startNewJob } = this.settings
    const reviewUnprocessed = (): void => {
      this.page.reportFailure(openReview())
    }
    const resultScreen = new ResultScreen(report, this.pageLanguage, {
      reviewUnprocessed: hasUnprocessedItems(await browserJob.jobLibrary())
        ? reviewUnprocessed
        : null,
      retry: () => {
        this.page.reportFailure(this.retry(chosenMigration))
      },
      startNewJob: () => {
        this.page.reportFailure(startNewJob())
      },
    })
    this.page.show('result', resultScreen.element)
  }
}
