import { DemoEngine } from './demo-engine.ts'
import { snapshotFileName, snapshotFileText } from './engine/snapshot-file.ts'
import type { SnapshotJob } from './engine/snapshot-job.ts'
import type { DemoProblem } from './fake/demo-spotify.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { DEMO_DATABASE_NAME, JobDatabase } from './storage/job-database.ts'
import { ConnectScreen } from './ui/connect-screen.ts'
import { downloadJson } from './ui/file-download.ts'
import type { Page } from './ui/page.ts'
import { SnapshotScreen } from './ui/snapshot-screen.ts'
import { reviewScreen } from './ui/text-screens.ts'

async function takeWholeSnapshot(snapshotJob: SnapshotJob): Promise<void> {
  const { status } = await snapshotJob.run()
  if (status !== 'finished') {
    throw new Error(`the snapshot did not finish: ${status}`)
  }
}

export async function startDemo(
  page: Page,
  pageLanguage: PageLanguage,
  problem: DemoProblem | null,
): Promise<void> {
  const jobDatabase = await JobDatabase.open(window, DEMO_DATABASE_NAME)
  await jobDatabase.discardJob()
  const { accountConnections, snapshotJob } = new DemoEngine(jobDatabase, problem, (update) => {
    if (update.phase === 'snapshot') {
      snapshotScreen.showUpdate(update)
    }
  })
  const snapshotScreen = new SnapshotScreen(pageLanguage, {
    openReview: () => {
      page.show('review', reviewScreen(pageLanguage))
    },
    download: async () => {
      const snapshot = await snapshotJob.snapshot()
      downloadJson(snapshotFileName(new Date()), snapshotFileText(snapshot))
    },
  })
  const showFailure = (error: unknown): void => {
    page.showFailure(error)
  }
  const connectScreen = new ConnectScreen(pageLanguage, accountConnections, {
    startSnapshot: () => {
      page.show('snapshot', snapshotScreen.element)
      takeWholeSnapshot(snapshotJob).catch(showFailure)
    },
    showFailure,
  })
  page.show('connect', connectScreen.element)
}
