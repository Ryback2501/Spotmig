import type { JobLocks } from '../src/browser/job-lock.ts'

interface LockRequest {
  readonly name: string
  readonly grant: () => void
}

export class TestLocks implements JobLocks {
  private requests: readonly LockRequest[] = []

  async request(
    name: string,
    { ifAvailable = false }: LockOptions,
    granted: (lock: Lock | null) => Promise<void>,
  ): Promise<void> {
    await Promise.resolve()
    const isFree = this.requests.every((request) => request.name !== name)
    if (!isFree && ifAvailable) {
      await granted(null)
      return
    }
    await new Promise<void>((resolve) => {
      this.requests = [...this.requests, { name, grant: resolve }]
      if (isFree) {
        resolve()
      }
    })
    await granted({ name, mode: 'exclusive' })
  }

  closeFirstTab(): void {
    const [closedRequest, ...otherRequests] = this.requests
    this.requests = otherRequests
    otherRequests.find(({ name }) => name === closedRequest?.name)?.grant()
  }

  async settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}
