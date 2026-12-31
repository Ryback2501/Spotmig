import type { RateLimitListener } from '../spotify/stored-wait.ts'
import type { JobState } from './job-state.ts'
import type { JobOutcome, JobWork, PausableJob } from './pausable-job.ts'

export interface JobProgress {
  report(state: JobState): Promise<void>
}

export function rateLimitListener(jobProgress: JobProgress): RateLimitListener {
  return {
    rateLimitStarted: (until) => jobProgress.report({ state: 'waiting-rate-limit', until }),
    rateLimitEnded: () => jobProgress.report({ state: 'running' }),
  }
}

export class ReportedJob {
  private readonly pausableJob: PausableJob
  private readonly jobProgress: JobProgress

  constructor(pausableJob: PausableJob, jobProgress: JobProgress) {
    this.pausableJob = pausableJob
    this.jobProgress = jobProgress
  }

  async run(work: JobWork): Promise<JobOutcome> {
    const outcome = await this.pausableJob.run(async (accountIdsByRole) => {
      await this.jobProgress.report({ state: 'running' })
      await work(accountIdsByRole)
    })
    if (outcome.status === 'finished') {
      await this.jobProgress.report({ state: 'finished' })
    }
    if (outcome.status === 'paused') {
      await this.jobProgress.report(outcome.pause)
    }
    return outcome
  }
}
