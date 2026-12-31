import type { StoredWait } from './stored-wait.ts'

export class Backoff {
  private readonly storedWait: StoredWait
  private readonly random: () => number

  constructor(storedWait: StoredWait, random: () => number) {
    this.storedWait = storedWait
    this.random = random
  }

  start(attemptNumber: number): Promise<void> {
    const parts = [this.storedWait, this.random, attemptNumber].length
    return Promise.reject(new Error(`not implemented: a wait with ${parts} parts`))
  }
}
