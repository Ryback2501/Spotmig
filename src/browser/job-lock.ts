export interface JobLocks {
  request(
    name: string,
    options: LockOptions,
    granted: (lock: Lock | null) => Promise<void>,
  ): Promise<void>
}

interface JobTab {
  useJob(): void
  showBusy(): void
  offerJob(): void
}

export class JobLock {
  private readonly locks: JobLocks | null
  private readonly name: string

  constructor(locks: JobLocks | null, databaseName: string) {
    this.locks = locks
    this.name = `${databaseName}:job`
  }

  async take(jobTab: JobTab): Promise<void> {
    if (this.locks === null || (await this.isGranted(this.locks, { ifAvailable: true }))) {
      jobTab.useJob()
      return
    }
    jobTab.showBusy()
    await this.isGranted(this.locks, {})
    jobTab.offerJob()
  }

  private isGranted(locks: JobLocks, options: LockOptions): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const holdUntilTabCloses = (lock: Lock | null): Promise<void> => {
        resolve(lock !== null)
        return lock === null ? Promise.resolve() : new Promise(() => undefined)
      }
      locks.request(this.name, options, holdUntilTabCloses).catch(reject)
    })
  }
}
