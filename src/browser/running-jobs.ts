const RUNNING_JOB_LOCK = 'spotmig:running-job'

interface SharedLocks {
  request(name: string, options: LockOptions, granted: () => Promise<void>): Promise<void>
  query(): Promise<LockManagerSnapshot>
}

async function waitUntilSettled(work: Iterable<Promise<unknown>>): Promise<void> {
  await Promise.allSettled(work)
}

export class RunningJobs {
  private readonly locks: SharedLocks | null
  private readonly jobsOfThisTab = new Set<Promise<unknown>>()

  constructor(locks: SharedLocks | null) {
    this.locks = locks
  }

  async markDuring<Result>(work: Promise<Result>): Promise<Result> {
    this.jobsOfThisTab.add(work)
    try {
      const [result] = await Promise.all([work, this.holdLockDuring(work)])
      return result
    } finally {
      this.jobsOfThisTab.delete(work)
    }
  }

  async isAnyRunning(): Promise<boolean> {
    if (this.jobsOfThisTab.size > 0) {
      return true
    }
    const { held = [] } = (await this.locks?.query()) ?? {}
    return held.some(({ name }) => name === RUNNING_JOB_LOCK)
  }

  waitForThisTab(): Promise<void> {
    return waitUntilSettled(this.jobsOfThisTab)
  }

  private async holdLockDuring(work: Promise<unknown>): Promise<void> {
    try {
      await this.locks?.request(RUNNING_JOB_LOCK, { mode: 'shared' }, () =>
        waitUntilSettled([work]),
      )
    } catch (error) {
      if (!(error instanceof DOMException)) {
        throw error
      }
    }
  }
}
