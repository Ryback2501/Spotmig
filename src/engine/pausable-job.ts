import type { Clock } from '../spotify/clock.ts'
import type { JobPause } from './job-pause.ts'
import type { JobStorage } from './job-storage.ts'

export type JobOutcome =
  | { readonly status: 'finished' }
  | { readonly status: 'paused'; readonly pause: JobPause }
  | { readonly status: 'refused'; readonly notBefore: number }

export class PausableJob {
  private readonly jobStorage: JobStorage
  private readonly clock: Clock

  constructor(jobStorage: JobStorage, clock: Clock) {
    this.jobStorage = jobStorage
    this.clock = clock
  }

  async run(work: () => Promise<void>): Promise<JobOutcome> {
    const pause = await this.jobStorage.pause()
    throw new Error(
      `not implemented: ${work.name} at ${this.clock.now()} after ${JSON.stringify(pause)}`,
    )
  }
}
