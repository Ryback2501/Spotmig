export class PausedByUserError extends Error {
  override readonly name = 'PausedByUserError'

  constructor() {
    super('the user paused the job')
  }
}

export class UserPause {
  request(): void {
    throw new Error('not implemented: requesting a pause')
  }

  stopIfRequested(): void {
    throw new Error('not implemented: stopping for a pause')
  }

  postponeDuring<Result>(work: () => Promise<Result>): Promise<Result> {
    return Promise.reject(new Error(`not implemented: postponing a pause during ${work.name}`))
  }
}
