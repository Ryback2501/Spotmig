import type { Clock } from '../spotify/clock.ts'
import type { AccountIdsByRole, AccountRefusal, JobAccounts } from './job-accounts.ts'
import { type JobPause, jobPause } from './job-pause.ts'
import type { JobStorage } from './job-storage.ts'

export type JobOutcome =
  | { readonly status: 'finished' }
  | { readonly status: 'paused'; readonly pause: JobPause }
  | { readonly status: 'version-refused' }
  | { readonly status: 'refused'; readonly notBefore: number }
  | { readonly status: 'accounts-refused'; readonly refusal: AccountRefusal }

export type JobWork = (accountIdsByRole: AccountIdsByRole) => Promise<void>

function pauseEnd(pause: JobPause): number | null {
  return 'notBefore' in pause ? pause.notBefore : null
}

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
    if (await this.jobStorage.isSavedByNewerVersion()) {
      return { status: 'version-refused' }
    }
    const earlierPause = await this.jobStorage.pause()
    const notBefore = earlierPause === null ? null : pauseEnd(earlierPause)
    if (notBefore !== null && this.clock.now() < notBefore) {
      return { status: 'refused', notBefore }
    }
    return this.runAndSavePause(work)
  }

  private async runAndSavePause(work: JobWork): Promise<JobOutcome> {
    try {
      return await this.runWithAccounts(work)
    } catch (error) {
      const pause = jobPause(error, this.clock.now())
      if (pause === null) {
        throw error
      }
      await this.jobStorage.savePause(pause)
      return { status: 'paused', pause }
    }
  }

  private async runWithAccounts(work: JobWork): Promise<JobOutcome> {
    const accountCheck = await this.jobAccounts.checkAndStore()
    if (accountCheck.status === 'refused') {
      return { status: 'accounts-refused', refusal: accountCheck.refusal }
    }
    await this.jobStorage.clearPause()
    await work(accountCheck.accountIdsByRole)
    return { status: 'finished' }
  }
}
