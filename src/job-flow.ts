import { BrowserJob, type SpotifyAccess } from './browser-job.ts'
import type { RunningJobs } from './browser/running-jobs.ts'
import type { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import type { StoragePersistence } from './browser/storage-persistence.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { JobControl } from './job-control.ts'
import { MigrationFlow } from './migration-flow.ts'
import { PersistenceWarning } from './persistence-warning.ts'
import type { StopCheck } from './engine/stopped-job.ts'
import type { SignInFailure, SignInResult } from './spotify/sign-in-failure.ts'
import type { JobDatabase } from './storage/job-database.ts'
import { PersistenceWarningStorage } from './storage/persistence-warning-storage.ts'
import { ConnectScreen } from './ui/connect-screen.ts'
import type { Page } from './ui/page.ts'
import { ReviewScreen } from './ui/review-screen.ts'
import { signInFailureScreen } from './ui/sign-in-failure-screen.ts'
import { SnapshotScreen } from './ui/snapshot-screen.ts'
import { newerJobScreen } from './ui/text-screens.ts'

export interface JobFlowSettings {
  readonly jobDatabase: JobDatabase
  readonly spotifyAccess: SpotifyAccess
  readonly runningJobs: RunningJobs
  readonly screenWakeLock: ScreenWakeLock
  readonly storagePersistence: StoragePersistence
  readonly changeClientId: (() => void) | null
  readonly onResume?: () => void
  readonly onRetry?: () => void
  readonly onDiscard?: () => void
}

export class JobFlow {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly settings: JobFlowSettings
  private readonly browserJob: BrowserJob
  private readonly jobControl: JobControl
  private readonly migrationFlow: MigrationFlow
  private readonly persistenceWarning: PersistenceWarning
  private readonly connectScreen: ConnectScreen
  private snapshotScreen: SnapshotScreen

  constructor(page: Page, pageLanguage: PageLanguage, settings: JobFlowSettings) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.settings = settings
    const { jobDatabase, spotifyAccess, storagePersistence } = settings
    this.browserJob = new BrowserJob(jobDatabase, spotifyAccess, (update) => {
      this.snapshotScreen.showUpdate(update)
    })
    const { accountConnections, stoppedJob } = this.browserJob
    const discard = (): Promise<void> => this.discardJob()
    this.jobControl = new JobControl(page, {
      ...settings,
      accountConnections,
      stoppedJob,
      showStop: (stopCheck) => this.showStop(stopCheck),
      discard,
    })
    this.migrationFlow = new MigrationFlow(page, pageLanguage, {
      ...settings,
      browserJob: this.browserJob,
      jobControl: this.jobControl,
      openReview: () => this.openReview(),
      startNewJob: discard,
    })
    this.persistenceWarning = new PersistenceWarning(
      page,
      storagePersistence,
      new PersistenceWarningStorage(jobDatabase),
    )
    this.snapshotScreen = this.newSnapshotScreen()
    this.connectScreen = this.newConnectScreen()
  }

  async open(): Promise<void> {
    const stage = await this.browserJob.stage()
    if (stage !== 'newer-version' && stage !== 'not-started') {
      await this.persistenceWarning.showIfOpen()
    }
    switch (stage) {
      case 'not-started':
        this.showConnectStep()
        break
      case 'newer-version':
        this.page.show('connect', newerJobScreen(this.pageLanguage))
        break
      case 'snapshot':
      case 'migration':
        await this.showStop(await this.browserJob.stoppedJob.checkAndStore(null))
        break
      case 'review':
        await this.openReview()
        break
      case 'result':
        await this.migrationFlow.showLatestResult()
    }
  }

  async openAfterSignIn(result: SignInResult): Promise<void> {
    const stage = await this.browserJob.stage()
    if (stage === 'snapshot' || stage === 'migration') {
      await this.persistenceWarning.showIfOpen()
      await this.showStop(await this.browserJob.stoppedJob.checkAndStore(result))
    } else if (stage === 'newer-version' || result === 'signed-in') {
      await this.open()
    } else {
      this.showSignInFailure(result)
    }
  }

  private async showStop(stopCheck: StopCheck): Promise<void> {
    await ((await this.browserJob.stage()) === 'snapshot'
      ? this.showSnapshotStop(stopCheck)
      : this.migrationFlow.showStop(stopCheck))
  }

  private async showSnapshotStop({ pause, notices, goesOn }: StopCheck): Promise<void> {
    this.page.show('snapshot', this.snapshotScreen.element)
    if (goesOn) {
      await this.runSnapshot()
      return
    }
    await this.browserJob.reportStoppedSnapshot(pause)
    this.snapshotScreen.explain(notices)
  }

  private showSignInFailure(failure: SignInFailure): void {
    const tryAgain = (): void => {
      this.page.reportFailure(this.open())
    }
    const actions = { tryAgain, changeClientId: null }
    this.page.show('connect', signInFailureScreen(failure, this.pageLanguage, actions))
  }

  private showConnectStep(): void {
    this.page.show('connect', this.connectScreen.element)
    this.reportSignInFailure(this.connectScreen.restoreConnections())
  }

  private reportSignInFailure(work: Promise<void>): void {
    this.page.reportSignInFailure(work, {
      tryAgain: () => {
        this.showConnectStep()
      },
      changeClientId: this.settings.changeClientId,
    })
  }

  private newConnectScreen(): ConnectScreen {
    return new ConnectScreen(this.pageLanguage, this.browserJob.accountConnections, {
      startSnapshot: () => {
        this.page.show('snapshot', this.snapshotScreen.element)
        this.page.reportFailure(this.persistenceWarning.askBrowserOrWarn())
        this.page.reportFailure(this.runSnapshot())
      },
      changeClientId: this.settings.changeClientId,
      reportSignInFailure: (work) => {
        this.reportSignInFailure(work)
      },
    })
  }

  private newSnapshotScreen(): SnapshotScreen {
    const jobActions = this.jobControl.actions({
      pause: () => {
        this.browserJob.snapshotJob.pause()
      },
      resume: () => this.runSnapshot(),
    })
    return new SnapshotScreen(this.pageLanguage, {
      ...jobActions,
      openReview: () => {
        this.page.reportFailure(this.openReview())
      },
      snapshot: () => this.browserJob.snapshotJob.snapshot(),
    })
  }

  private async runSnapshot(): Promise<void> {
    await this.jobControl.waitForOutcome('snapshot', this.browserJob.snapshotJob.run())
  }

  private async discardJob(): Promise<void> {
    await this.browserJob.discardJob()
    this.persistenceWarning.forget()
    this.settings.onDiscard?.()
    this.snapshotScreen = this.newSnapshotScreen()
    this.showConnectStep()
  }

  private async openReview(): Promise<void> {
    const jobLibrary = await this.browserJob.jobLibrary()
    const reviewScreen = new ReviewScreen(jobLibrary, this.pageLanguage, {
      startMigration: (plan, likedOrder) => {
        this.page.reportFailure(this.migrationFlow.migrate({ job: plan, likedOrder }))
      },
      discard: () => {
        this.page.reportFailure(this.discardJob())
      },
    })
    this.page.show('review', reviewScreen.element)
  }
}
