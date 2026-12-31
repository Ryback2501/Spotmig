import { DemoEngine } from './demo-engine.ts'
import { snapshotFileName, snapshotFileText } from './engine/snapshot-file.ts'
import type { DemoProblem } from './fake/demo-spotify.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { DEMO_DATABASE_NAME, JobDatabase } from './storage/job-database.ts'
import { ConnectScreen } from './ui/connect-screen.ts'
import { downloadJson } from './ui/file-download.ts'
import type { Page } from './ui/page.ts'
import { ReviewScreen } from './ui/review-screen.ts'
import { SnapshotScreen } from './ui/snapshot-screen.ts'
import { migrationScreen } from './ui/text-screens.ts'

interface DemoSettings {
  readonly jobDatabase: JobDatabase
  readonly problem: DemoProblem | null
}

class Demo {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly demoEngine: DemoEngine
  private readonly snapshotScreen: SnapshotScreen

  constructor(page: Page, pageLanguage: PageLanguage, { jobDatabase, problem }: DemoSettings) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.snapshotScreen = new SnapshotScreen(pageLanguage, {
      openReview: () => {
        this.reportFailure(this.openReview())
      },
      download: () => this.downloadSnapshot(),
    })
    this.demoEngine = new DemoEngine(jobDatabase, problem, (update) => {
      if (update.phase === 'snapshot') {
        this.snapshotScreen.showUpdate(update)
      }
    })
  }

  start(): void {
    const connectScreen = new ConnectScreen(this.pageLanguage, this.demoEngine.accountConnections, {
      startSnapshot: () => {
        this.reportFailure(this.takeSnapshot())
      },
      showFailure: (error) => {
        this.page.showFailure(error)
      },
    })
    this.page.show('connect', connectScreen.element)
  }

  private async takeSnapshot(): Promise<void> {
    this.page.show('snapshot', this.snapshotScreen.element)
    const { status } = await this.demoEngine.snapshotJob.run()
    if (status !== 'finished') {
      throw new Error(`the snapshot did not finish: ${status}`)
    }
  }

  private async downloadSnapshot(): Promise<void> {
    const snapshot = await this.demoEngine.snapshotJob.snapshot()
    downloadJson(snapshotFileName(new Date()), snapshotFileText(snapshot))
  }

  private async openReview(): Promise<void> {
    const snapshot = await this.demoEngine.snapshotJob.snapshot()
    const reviewScreen = new ReviewScreen(snapshot, this.pageLanguage, () => {
      this.page.show('migrate', migrationScreen(this.pageLanguage))
    })
    this.page.show('review', reviewScreen.element)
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
  problem: DemoProblem | null,
): Promise<void> {
  const jobDatabase = await JobDatabase.open(window, DEMO_DATABASE_NAME)
  await jobDatabase.discardJob()
  new Demo(page, pageLanguage, { jobDatabase, problem }).start()
}
