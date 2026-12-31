import type { StoredWait, WaitReason } from './stored-wait.ts'

export const MAXIMUM_ATTEMPTS = 5
const FIRST_WAIT_LIMIT_MILLISECONDS = 1000

export class Backoff {
  private readonly storedWait: StoredWait
  private readonly random: () => number

  constructor(storedWait: StoredWait, random: () => number) {
    this.storedWait = storedWait
    this.random = random
  }

  start(attemptNumber: number, reason: WaitReason): Promise<void> {
    const waitLimit = FIRST_WAIT_LIMIT_MILLISECONDS * 2 ** (attemptNumber - 1)
    return this.storedWait.start(Math.round(this.random() * waitLimit), reason)
  }
}
