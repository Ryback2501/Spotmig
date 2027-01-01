import type { Clock } from '../spotify/clock.ts'
import type { AccountIdsByRole, AccountRefusal, JobAccounts } from './job-accounts.ts'
import { allRoles, type JobPause, jobPause } from './job-pause.ts'
import { resumeTime } from './job-state.ts'
import type { JobStorage } from './job-storage.ts'

export type JobOutcome =
  | { readonly status: 'finished' }
  | { readonly status: 'paused'; readonly pause: JobPause }
  | { readonly status: 'version-refused' }
  | { readonly status: 'refused'; readonly notBefore: number }
  | { readonly status: 'accounts-refused'; readonly refusal: AccountRefusal }

export type JobWork = (accountIdsByRole: AccountIdsByRole) => Promise<void>

export class PausableJob {
  private readonly jobStorage: JobStorage
  private readonly clock: Clock
  private readonly jobAccounts: JobAccounts

  constructor(jobStorage: JobStorage, clock: Clock, jobAccounts: JobAccounts) {
    this.jobStorage = jobStorage
    this.clock = clock
    this.jobAccounts = jobAccounts
  }

  async run(work: JobWork): Promise<JobOutcome> {
    try {
      return await this.runIfAllowed(work)
    } catch (error) {
      return this.savePauseFor(error)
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
    return pause.state === 'sign-in-needed'
      ? { ...pause, roles: allRoles(pause.roles, await this.jobAccounts.missingRoles()) }
      : pause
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
      const { missingRoles } = accountCheck
      return { status: 'paused', pause: { state: 'sign-in-needed', roles: missingRoles } }
    }
    if (accountCheck.status === 'refused') {
      return { status: 'accounts-refused', refusal: accountCheck.refusal }
    }
    await this.jobStorage.clearPause()
    await work(accountCheck.accountIdsByRole)
    return { status: 'finished' }
  }
}
