import type { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import type { AccountConnections } from './engine/account-connections.ts'
import type { JobOutcome } from './engine/pausable-job.ts'
import type { DiscardableJobActions } from './ui/job-button.ts'
import type { Page } from './ui/page.ts'

interface JobControlSettings {
  readonly accountConnections: AccountConnections
  readonly screenWakeLock: ScreenWakeLock
  discard(): Promise<void>
}

interface RunningWork {
  pause(): void
  resume(): Promise<void>
}

export class JobControl {
  private readonly page: Page
  private readonly settings: JobControlSettings

  constructor(page: Page, settings: JobControlSettings) {
    this.page = page
    this.settings = settings
  }

  actions({ pause, resume }: RunningWork): DiscardableJobActions {
    return {
      pause,
      resume: () => {
        this.page.reportFailure(resume())
      },
      signIn: (role) => {
        this.page.reportFailure(this.settings.accountConnections.signInAgain(role).then(resume))
      },
      discard: () => {
        this.page.reportFailure(this.settings.discard())
      },
    }
  }

  async waitForOutcome(jobName: string, pendingOutcome: Promise<JobOutcome>): Promise<JobOutcome> {
    const outcome = await this.settings.screenWakeLock.keepDuring(pendingOutcome)
    const state = outcome.status === 'paused' ? outcome.pause.state : null
    const canGoOn = state !== null && state !== 'waiting-for-choice'
    if (outcome.status !== 'finished' && !canGoOn) {
      throw new Error(`the ${jobName} did not finish: ${state ?? outcome.status}`)
    }
    return outcome
  }
}
