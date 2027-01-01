import type { RunningJobs } from './browser/running-jobs.ts'
import type { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import type { AccountConnections } from './engine/account-connections.ts'
import type { JobOutcome } from './engine/pausable-job.ts'
import type { StopCheck, StoppedJob } from './engine/stopped-job.ts'
import { signInResult } from './spotify/sign-in-failure.ts'
import type { Role } from './spotify/spotify-request.ts'
import type { DiscardableJobActions } from './ui/job-button.ts'
import type { Page } from './ui/page.ts'

interface JobControlSettings {
  readonly accountConnections: AccountConnections
  readonly stoppedJob: StoppedJob
  readonly runningJobs: RunningJobs
  readonly screenWakeLock: ScreenWakeLock
  showStop(stopCheck: StopCheck): Promise<void>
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
        this.page.reportFailure(this.signIn(role, resume))
      },
      discard: () => {
        this.page.reportFailure(this.settings.discard())
      },
    }
  }

  async waitForOutcome(jobName: string, pendingOutcome: Promise<JobOutcome>): Promise<JobOutcome> {
    const { runningJobs, screenWakeLock, showStop, stoppedJob } = this.settings
    const outcome = await screenWakeLock.keepDuring(runningJobs.markDuring(pendingOutcome))
    if (isDifferentAccount(outcome)) {
      await showStop(await stoppedJob.checkAndStore(null))
      return outcome
    }
    const state = outcome.status === 'paused' ? outcome.pause.state : null
    const canGoOn = state !== null && state !== 'waiting-for-choice'
    if (outcome.status !== 'finished' && !canGoOn) {
      throw new Error(`the ${jobName} did not finish: ${state ?? outcome.status}`)
    }
    return outcome
  }

  private async signIn(role: Role, resume: () => Promise<void>): Promise<void> {
    const { accountConnections, showStop, stoppedJob } = this.settings
    const result = await signInResult(accountConnections.signInAgain(role))
    const stopCheck = await stoppedJob.checkAndStore(result)
    await (stopCheck.goesOn ? resume() : showStop(stopCheck))
  }
}

function isDifferentAccount(outcome: JobOutcome): boolean {
  return outcome.status === 'accounts-refused' && outcome.refusal.reason === 'different-account'
}
