import { BrowserJob, type SpotifyAccess } from './browser-job.ts'
import type { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import type { FinalReport } from './engine/final-report.ts'
import { hasUnprocessedItems } from './engine/job-library.ts'
import type { LikedOrder } from './engine/library-migration.ts'
import type { MigrationRun } from './engine/migration-run.ts'
import type { MigrationJob } from './engine/migration.ts'
import type { JobOutcome } from './engine/pausable-job.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import type { JobDatabase } from './storage/job-database.ts'
import { ConnectScreen } from './ui/connect-screen.ts'
import type { JobActions } from './ui/job-button.ts'
import { MigrationScreen } from './ui/migration-screen.ts'
import type { Page } from './ui/page.ts'
import { ResultScreen } from './ui/result-screen.ts'
import { ReviewScreen } from './ui/review-screen.ts'
import { SnapshotScreen } from './ui/snapshot-screen.ts'

interface JobFlowSettings {
  readonly jobDatabase: JobDatabase
  readonly spotifyAccess: SpotifyAccess
  readonly screenWakeLock: ScreenWakeLock
  readonly changeClientId: (() => void) | null
  onResume?(): void
  onRetry?(): void
}

interface ChosenMigration {
  readonly job: MigrationJob
  readonly likedOrder: LikedOrder
}

function checkOutcome(jobName: string, outcome: JobOutcome): void {
  const state = outcome.status === 'paused' ? outcome.pause.state : null
  const canGoOn = state !== null && state !== 'waiting-for-choice'
  if (outcome.status !== 'finished' && !canGoOn) {
    throw new Error(`the ${jobName} did not finish: ${state ?? outcome.status}`)
  }
}

export class JobFlow {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly browserJob: BrowserJob
  private readonly settings: JobFlowSettings
  private readonly connectScreen: ConnectScreen
  private snapshotScreen: SnapshotScreen

  constructor(page: Page, pageLanguage: PageLanguage, settings: JobFlowSettings) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.settings = settings
    this.snapshotScreen = this.newSnapshotScreen()
    this.browserJob = new BrowserJob(settings.jobDatabase, settings.spotifyAccess, (update) => {
      this.snapshotScreen.showUpdate(update)
    })
    this.connectScreen = new ConnectScreen(pageLanguage, this.browserJob.accountConnections, {
      startSnapshot: () => {
        this.page.show('snapshot', this.snapshotScreen.element)
        this.page.reportFailure(this.runSnapshot())
      },
      changeClientId: settings.changeClientId,
      reportSignInFailure: (work) => {
        this.reportSignInFailure(work)
      },
    })
  }

  start(): void {
    this.page.show('connect', this.connectScreen.element)
    this.reportSignInFailure(this.connectScreen.restoreConnections())
  }

  private reportSignInFailure(work: Promise<void>): void {
    this.page.reportSignInFailure(work, {
      tryAgain: () => {
        this.start()
      },
      changeClientId: this.settings.changeClientId,
    })
  }

  private newSnapshotScreen(): SnapshotScreen {
    return new SnapshotScreen(this.pageLanguage, {
      ...this.jobActions(
        () => {
          this.browserJob.snapshotJob.pause()
        },
        () => this.runSnapshot(),
      ),
      openReview: () => {
        this.page.reportFailure(this.openReview())
      },
      snapshot: () => this.browserJob.snapshotJob.snapshot(),
    })
  }

  private async startNewJob(): Promise<void> {
    await this.browserJob.discardJob()
    this.snapshotScreen = this.newSnapshotScreen()
    this.start()
  }

  private async runSnapshot(): Promise<void> {
    const pendingOutcome = this.browserJob.snapshotJob.run()
    checkOutcome('snapshot', await this.settings.screenWakeLock.keepDuring(pendingOutcome))
  }

  private async openReview(): Promise<void> {
    const jobLibrary = await this.browserJob.jobLibrary()
    const reviewScreen = new ReviewScreen(jobLibrary, this.pageLanguage, (plan, likedOrder) => {
      this.page.reportFailure(this.migrate({ job: plan, likedOrder }))
    })
    this.page.show('review', reviewScreen.element)
  }

  private migrate(chosenMigration: ChosenMigration): Promise<void> {
    const { job, likedOrder } = chosenMigration
    return this.followMigration(chosenMigration, (migrationRun) =>
      migrationRun.run(job, likedOrder),
    )
  }

  private retry(chosenMigration: ChosenMigration): Promise<void> {
    const { job, likedOrder } = chosenMigration
    this.settings.onRetry?.()
    return this.followMigration(chosenMigration, (migrationRun) =>
      migrationRun.retry(job, likedOrder),
    )
  }

  private async followMigration(
    chosenMigration: ChosenMigration,
    start: (migrationRun: MigrationRun) => Promise<JobOutcome>,
  ): Promise<void> {
    const { job, likedOrder } = chosenMigration
    const migrationRun = this.browserJob.migrationRun((update) => {
      migrationScreen.showUpdate(update)
    })
    const showEnd = async (outcome: JobOutcome): Promise<void> => {
      checkOutcome('migration', outcome)
      if (outcome.status === 'finished') {
        await this.showResult(await migrationRun.report(job), chosenMigration)
      }
    }
    const resume = async (): Promise<void> => {
      this.settings.onResume?.()
      await showEnd(
        await this.settings.screenWakeLock.keepDuring(migrationRun.resume(job, likedOrder)),
      )
    }
    const pause = (): void => {
      migrationRun.pause()
    }
    const migrationScreen = new MigrationScreen(this.pageLanguage, this.jobActions(pause, resume))
    this.page.show('migrate', migrationScreen.element)
    await showEnd(await this.settings.screenWakeLock.keepDuring(start(migrationRun)))
  }

  private async showResult(report: FinalReport, chosenMigration: ChosenMigration): Promise<void> {
    const reviewUnprocessed = (): void => {
      this.page.reportFailure(this.openReview())
    }
    const resultScreen = new ResultScreen(report, this.pageLanguage, {
      reviewUnprocessed: hasUnprocessedItems(await this.browserJob.jobLibrary())
        ? reviewUnprocessed
        : null,
      retry: () => {
        this.page.reportFailure(this.retry(chosenMigration))
      },
      startNewJob: () => {
        this.page.reportFailure(this.startNewJob())
      },
    })
    this.page.show('result', resultScreen.element)
  }

  private jobActions(pause: () => void, resume: () => Promise<void>): JobActions {
    return {
      pause,
      resume: () => {
        this.page.reportFailure(resume())
      },
      signIn: (role) => {
        this.page.reportFailure(this.browserJob.accountConnections.signInAgain(role).then(resume))
      },
    }
  }
}
