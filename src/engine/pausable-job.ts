import type { Clock } from '../spotify/clock.ts'
import { type JobPause, jobPause } from './job-pause.ts'
import type { JobStorage } from './job-storage.ts'

export type JobOutcome =
  | { readonly status: 'finished' }
  | { readonly status: 'paused'; readonly pause: JobPause }
  | { readonly status: 'refused'; readonly notBefore: number }

function pauseEnd(pause: JobPause): number | null {
  return 'notBefore' in pause ? pause.notBefore : null
}

export class PausableJob {
  private readonly jobStorage: JobStorage
  private readonly clock: Clock

  constructor(jobStorage: JobStorage, clock: Clock) {
    this.jobStorage = jobStorage
    this.clock = clock
  }

  async run(work: () => Promise<void>): Promise<JobOutcome> {
    const earlierPause = await this.jobStorage.pause()
    const notBefore = earlierPause === null ? null : pauseEnd(earlierPause)
    if (notBefore !== null && this.clock.now() < notBefore) {
      return { status: 'refused', notBefore }
    }
    await this.jobStorage.clearPause()
    return this.runAndSavePause(work)
  }

  private async runAndSavePause(work: () => Promise<void>): Promise<JobOutcome> {
    try {
      await work()
      return { status: 'finished' }
    } catch (error) {
      const pause = jobPause(error, this.clock.now())
      if (pause === null) {
        throw error
      }
      await this.jobStorage.savePause(pause)
      return { status: 'paused', pause }
    }
  }
}
