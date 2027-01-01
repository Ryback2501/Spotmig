import { JobLock } from './browser/job-lock.ts'
import { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import { DemoEngine } from './demo-engine.ts'
import type { FinalReport } from './engine/final-report.ts'
import { hasUnprocessedItems } from './engine/job-library.ts'
import type { LikedOrder } from './engine/library-migration.ts'
import type { MigrationRun } from './engine/migration-run.ts'
import type { MigrationJob } from './engine/migration.ts'
import type { JobOutcome } from './engine/pausable-job.ts'
import type { DemoOptions } from './fake/demo-spotify.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { DEMO_DATABASE_NAME, JobDatabase } from './storage/job-database.ts'
import { ConnectScreen } from './ui/connect-screen.ts'
import type { JobActions } from './ui/job-button.ts'
import { MigrationScreen } from './ui/migration-screen.ts'
import type { Page } from './ui/page.ts'
import { ResultScreen } from './ui/result-screen.ts'
import { ReviewScreen } from './ui/review-screen.ts'
import { SnapshotScreen } from './ui/snapshot-screen.ts'
import { busyTabScreen, freeTabScreen } from './ui/tab-screens.ts'

interface DemoSettings {
  readonly jobDatabase: JobDatabase
  readonly options: DemoOptions
  readonly screenWakeLock: ScreenWakeLock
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

class Demo {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly demoEngine: DemoEngine
  private readonly screenWakeLock: ScreenWakeLock
  private readonly connectScreen: ConnectScreen
  private snapshotScreen: SnapshotScreen

  constructor(
    page: Page,
    pageLanguage: PageLanguage,
    { jobDatabase, options, screenWakeLock }: DemoSettings,
  ) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.screenWakeLock = screenWakeLock
    this.snapshotScreen = this.newSnapshotScreen()
    this.demoEngine = new DemoEngine(jobDatabase, options, (update) => {
      this.snapshotScreen.showUpdate(update)
    })
    this.connectScreen = new ConnectScreen(pageLanguage, this.demoEngine.accountConnections, {
      startSnapshot: () => {
        this.page.show('snapshot', this.snapshotScreen.element)
        this.reportFailure(this.runSnapshot())
      },
      showFailure: (error) => {
        this.page.showFailure(error)
      },
    })
  }

  start(): void {
    this.page.show('connect', this.connectScreen.element)
  }

  private newSnapshotScreen(): SnapshotScreen {
    return new SnapshotScreen(this.pageLanguage, {
      ...this.jobActions(
        () => {
          this.demoEngine.snapshotJob.pause()
        },
        () => this.runSnapshot(),
      ),
      openReview: () => {
        this.reportFailure(this.openReview())
      },
      snapshot: () => this.demoEngine.snapshotJob.snapshot(),
    })
  }

  private async startNewJob(): Promise<void> {
    await this.demoEngine.discardJob()
    this.snapshotScreen = this.newSnapshotScreen()
    this.start()
  }

  private async runSnapshot(): Promise<void> {
    const pendingOutcome = this.demoEngine.snapshotJob.run()
    checkOutcome('snapshot', await this.screenWakeLock.keepDuring(pendingOutcome))
  }

  private async openReview(): Promise<void> {
    const jobLibrary = await this.demoEngine.jobLibrary()
    const reviewScreen = new ReviewScreen(jobLibrary, this.pageLanguage, (plan, likedOrder) => {
      this.reportFailure(this.migrate({ job: plan, likedOrder }))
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
    this.demoEngine.acceptRefusedItems()
    return this.followMigration(chosenMigration, (migrationRun) =>
      migrationRun.retry(job, likedOrder),
    )
  }

  private async followMigration(
    chosenMigration: ChosenMigration,
    start: (migrationRun: MigrationRun) => Promise<JobOutcome>,
  ): Promise<void> {
    const { job, likedOrder } = chosenMigration
    const migrationRun = this.demoEngine.migrationRun((update) => {
      migrationScreen.showUpdate(update)
    })
    const showEnd = async (outcome: JobOutcome): Promise<void> => {
      checkOutcome('migration', outcome)
      if (outcome.status === 'finished') {
        await this.showResult(await migrationRun.report(job), chosenMigration)
      }
    }
    const resume = async (): Promise<void> => {
      this.demoEngine.endProblem()
      await showEnd(await this.screenWakeLock.keepDuring(migrationRun.resume(job, likedOrder)))
    }
    const pause = (): void => {
      migrationRun.pause()
    }
    const migrationScreen = new MigrationScreen(this.pageLanguage, this.jobActions(pause, resume))
    this.page.show('migrate', migrationScreen.element)
    await showEnd(await this.screenWakeLock.keepDuring(start(migrationRun)))
  }

  private async showResult(report: FinalReport, chosenMigration: ChosenMigration): Promise<void> {
    const reviewUnprocessed = (): void => {
      this.reportFailure(this.openReview())
    }
    const resultScreen = new ResultScreen(report, this.pageLanguage, {
      reviewUnprocessed: hasUnprocessedItems(await this.demoEngine.jobLibrary())
        ? reviewUnprocessed
        : null,
      retry: () => {
        this.reportFailure(this.retry(chosenMigration))
      },
      startNewJob: () => {
        this.reportFailure(this.startNewJob())
      },
    })
    this.page.show('result', resultScreen.element)
  }

  private jobActions(pause: () => void, resume: () => Promise<void>): JobActions {
    return {
      pause,
      resume: () => {
        this.reportFailure(resume())
      },
      signIn: (role) => {
        this.reportFailure(this.demoEngine.accountConnections.signInAgain(role).then(resume))
      },
    }
  }

  private reportFailure(work: Promise<void>): void {
    work.catch((error: unknown) => {
      this.page.showFailure(error)
    })
  }
}

async function openDemo(
  page: Page,
  pageLanguage: PageLanguage,
  options: DemoOptions,
): Promise<void> {
  const hasWakeLock = options.problem !== 'no-wake-lock' && 'wakeLock' in navigator
  const screenWakeLock = new ScreenWakeLock(hasWakeLock ? navigator.wakeLock : null)
  const jobDatabase = await JobDatabase.open(window, DEMO_DATABASE_NAME)
  await jobDatabase.discardJob()
  new Demo(page, pageLanguage, { jobDatabase, options, screenWakeLock }).start()
}

export async function startDemo(
  page: Page,
  pageLanguage: PageLanguage,
  options: DemoOptions,
): Promise<void> {
  const hasLocks = options.problem !== 'no-locks' && 'locks' in navigator
  if (!hasLocks) {
    page.showUnlockedTabsWarning()
  }
  const useJob = (): void => {
    openDemo(page, pageLanguage, options).catch((error: unknown) => {
      page.showFailure(error)
    })
  }
  await new JobLock(hasLocks ? navigator.locks : null, DEMO_DATABASE_NAME).take({
    useJob,
    showBusy: () => {
      page.show('connect', busyTabScreen(pageLanguage))
    },
    offerJob: () => {
      page.show('connect', freeTabScreen(pageLanguage, useJob))
    },
  })
}
