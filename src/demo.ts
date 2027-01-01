import { DemoEngine } from './demo-engine.ts'
import type { JobState } from './engine/job-state.ts'
import type { LikedOrder } from './engine/library-migration.ts'
import type { MigrationJob } from './engine/migration.ts'
import type { JobOutcome } from './engine/pausable-job.ts'
import { snapshotFileName, snapshotFileText } from './engine/snapshot-file.ts'
import type { DemoOptions } from './fake/demo-spotify.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { DEMO_DATABASE_NAME, JobDatabase } from './storage/job-database.ts'
import { ConnectScreen } from './ui/connect-screen.ts'
import { downloadJson } from './ui/file-download.ts'
import { MigrationScreen } from './ui/migration-screen.ts'
import type { Page } from './ui/page.ts'
import { ReviewScreen } from './ui/review-screen.ts'
import { SnapshotScreen } from './ui/snapshot-screen.ts'

interface DemoSettings {
  readonly jobDatabase: JobDatabase
  readonly options: DemoOptions
}

const RESUMABLE_STATES: readonly JobState['state'][] = [
  'paused',
  'paused-rate-limit',
  'quota-exhausted',
]

function checkOutcome(jobName: string, outcome: JobOutcome): void {
  const state = outcome.status === 'paused' ? outcome.pause.state : null
  const canBeResumed = state !== null && RESUMABLE_STATES.includes(state)
  if (outcome.status !== 'finished' && !canBeResumed) {
    throw new Error(`the ${jobName} did not finish: ${state ?? outcome.status}`)
  }
}

class Demo {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly demoEngine: DemoEngine
  private readonly snapshotScreen: SnapshotScreen

  constructor(page: Page, pageLanguage: PageLanguage, { jobDatabase, options }: DemoSettings) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.snapshotScreen = new SnapshotScreen(pageLanguage, {
      pause: () => {
        this.demoEngine.snapshotJob.pause()
      },
      resume: () => {
        this.reportFailure(this.runSnapshot())
      },
      openReview: () => {
        this.reportFailure(this.openReview())
      },
      download: () => this.downloadSnapshot(),
    })
    this.demoEngine = new DemoEngine(jobDatabase, options, (update) => {
      this.snapshotScreen.showUpdate(update)
    })
  }

  start(): void {
    const connectScreen = new ConnectScreen(this.pageLanguage, this.demoEngine.accountConnections, {
      startSnapshot: () => {
        this.page.show('snapshot', this.snapshotScreen.element)
        this.reportFailure(this.runSnapshot())
      },
      showFailure: (error) => {
        this.page.showFailure(error)
      },
    })
    this.page.show('connect', connectScreen.element)
  }

  private async runSnapshot(): Promise<void> {
    checkOutcome('snapshot', await this.demoEngine.snapshotJob.run())
  }

  private async downloadSnapshot(): Promise<void> {
    const snapshot = await this.demoEngine.snapshotJob.snapshot()
    downloadJson(snapshotFileName(new Date()), snapshotFileText(snapshot))
  }

  private async openReview(): Promise<void> {
    const snapshot = await this.demoEngine.snapshotJob.snapshot()
    const reviewScreen = new ReviewScreen(snapshot, this.pageLanguage, (plan, likedOrder) => {
      this.reportFailure(this.migrate(plan, likedOrder))
    })
    this.page.show('review', reviewScreen.element)
  }

  private async migrate(job: MigrationJob, likedOrder: LikedOrder): Promise<void> {
    const migrationRun = this.demoEngine.migrationRun((update) => {
      migrationScreen.showUpdate(update)
    })
    const resume = async (): Promise<void> => {
      this.demoEngine.endProblem()
      checkOutcome('migration', await migrationRun.resume(job, likedOrder))
    }
    const migrationScreen = new MigrationScreen(this.pageLanguage, {
      pause: () => {
        migrationRun.pause()
      },
      resume: () => {
        this.reportFailure(resume())
      },
    })
    this.page.show('migrate', migrationScreen.element)
    checkOutcome('migration', await migrationRun.run(job, likedOrder))
  }

  private reportFailure(work: Promise<void>): void {
    work.catch((error: unknown) => {
      this.page.showFailure(error)
    })
  }
}

export async function startDemo(
  page: Page,
  pageLanguage: PageLanguage,
  options: DemoOptions,
): Promise<void> {
  const jobDatabase = await JobDatabase.open(window, DEMO_DATABASE_NAME)
  await jobDatabase.discardJob()
  new Demo(page, pageLanguage, { jobDatabase, options }).start()
}
