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

  stopIfRequested(): void {
    if (this.isRequested && !this.isPostponed) {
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
