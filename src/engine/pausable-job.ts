import type { Clock } from '../spotify/clock.ts'
import type { UserPause } from '../spotify/user-pause.ts'
import type { AccountIdsByRole, AccountRefusal, JobAccounts } from './job-accounts.ts'
import { type JobPause, jobPause } from './job-pause.ts'
import { resumeTime } from './job-state.ts'
import type { JobStorage } from './job-storage.ts'

export type JobOutcome =
  | { readonly status: 'finished' }
  | { readonly status: 'paused'; readonly pause: JobPause }
  | { readonly status: 'version-refused' }
  | { readonly status: 'refused'; readonly notBefore: number }
  | { readonly status: 'accounts-refused'; readonly refusal: AccountRefusal }

export type JobWork = (accountIdsByRole: AccountIdsByRole) => Promise<void>

export interface PausableJobDependencies {
  readonly jobStorage: JobStorage
  readonly clock: Clock
  readonly jobAccounts: JobAccounts
  readonly userPause: UserPause
}

export class PausableJob {
  private readonly jobStorage: JobStorage
  private readonly clock: Clock
  private readonly jobAccounts: JobAccounts
  private readonly userPause: UserPause

  constructor({ jobStorage, clock, jobAccounts, userPause }: PausableJobDependencies) {
    this.jobStorage = jobStorage
    this.clock = clock
    this.jobAccounts = jobAccounts
    this.userPause = userPause
  }

  async run(work: JobWork): Promise<JobOutcome> {
    try {
      return await this.runIfAllowed(work)
    } catch (error) {
      await this.signOutRefusedAccount(error)
      return this.savePauseFor(error)
    }
  }

  private async signOutRefusedAccount(error: unknown): Promise<void> {
    const pause = jobPause(error, this.clock.now())
    if (pause?.state === 'sign-in-needed') {
      await this.jobAccounts.signOut(pause.roles)
    }
  }

  private async savePauseFor(error: unknown): Promise<JobOutcome> {
    const pause = await this.pauseFor(error)
    if (pause.state !== 'paused-storage') {
      try {
        await this.jobStorage.savePause(pause)
      } catch (storageError) {
        return this.savePauseFor(storageError)
      }
    }
    return { status: 'paused', pause }
  }

  private async pauseFor(error: unknown): Promise<JobPause> {
    const pause = jobPause(error, this.clock.now())
    if (pause === null) {
      throw error
    }
    if (pause.state !== 'sign-in-needed') {
      return pause
    }
    return this.userPause.hasBeenRequested()
      ? { state: 'paused' }
      : { ...pause, roles: await this.jobAccounts.missingRoles() }
  }

  private async runIfAllowed(work: JobWork): Promise<JobOutcome> {
    if (await this.jobStorage.isSavedByNewerVersion()) {
      return { status: 'version-refused' }
    }
    const earlierPause = await this.jobStorage.pause()
    const notBefore = earlierPause === null ? null : resumeTime(earlierPause)
    if (notBefore !== null && this.clock.now() < notBefore) {
      return { status: 'refused', notBefore }
    }
    return this.runWithAccounts(work)
  }

  private async runWithAccounts(work: JobWork): Promise<JobOutcome> {
    const accountCheck = await this.jobAccounts.checkAndStore()
    if (accountCheck.status === 'sign-in-needed') {
      return { status: 'paused', pause: { state: 'sign-in-needed', roles: accountCheck.roles } }
    }
    if (accountCheck.status === 'refused') {
      return { status: 'accounts-refused', refusal: accountCheck.refusal }
    }
    await this.jobStorage.clearPause()
    await work(accountCheck.accountIdsByRole)
    return { status: 'finished' }
  }
}
