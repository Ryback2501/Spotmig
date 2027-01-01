export class PausedByUserError extends Error {
  override readonly name = 'PausedByUserError'

  constructor() {
    super('the user paused the job')
  }
}

export class UserPause {
  private isRequested = false
  private isPostponed = false

  request(): void {
    this.isRequested = true
  }

  withdraw(): void {
    this.isRequested = false
  }

  hasBeenRequested(): boolean {
    return this.isRequested
  }

  stopIfRequested(): void {
    if (!this.isPostponed) {
      this.stopEvenIfPostponed()
    }
  }

  stopEvenIfPostponed(): void {
    if (this.isRequested) {
      throw new PausedByUserError()
    }
  }

  async postponeDuring<Result>(work: () => Promise<Result>): Promise<Result> {
    this.isPostponed = true
    try {
      return await work()
    } finally {
      this.isPostponed = false
    }
  }
}
