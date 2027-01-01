import type { JobLocks } from '../src/browser/job-lock.ts'

interface HeldLock {
  readonly name: string
  readonly grant: () => void
}

export class TestLocks implements JobLocks {
  private locks: readonly HeldLock[] = []

  async request(
    name: string,
    { ifAvailable = false }: LockOptions,
    granted: (lock: Lock | null) => Promise<void>,
  ): Promise<void> {
    await Promise.resolve()
    const isFree = this.locks.every((lock) => lock.name !== name)
    if (!isFree && ifAvailable) {
      await granted(null)
      return
    }
    await new Promise<void>((resolve) => {
      this.locks = [...this.locks, { name, grant: resolve }]
      if (isFree) {
        resolve()
      }
    })
    await granted({ name, mode: 'exclusive' })
  }

  closeFirstTab(): void {
    const [closedLock, ...otherLocks] = this.locks
    this.locks = otherLocks
    otherLocks.find(({ name }) => name === closedLock?.name)?.grant()
  }

  async settled(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}
