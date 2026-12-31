import type { Clock } from './clock.ts'

export interface WaitStorage {
  waitEnd(): Promise<number | null>
  saveWaitEnd(time: number): Promise<void>
}

export class StoredWait {
  private readonly clock: Clock
  private readonly waitStorage: WaitStorage

  constructor(clock: Clock, waitStorage: WaitStorage) {
    this.clock = clock
    this.waitStorage = waitStorage
  }

  start(milliseconds: number): Promise<void> {
    const waitEnd = this.clock.now() + milliseconds
    return Promise.reject(new Error(`not implemented: storing the wait until ${waitEnd}`))
  }

  async waitOut(): Promise<void> {
    const waitEnd = await this.waitStorage.waitEnd()
    throw new Error(`not implemented: waiting until ${waitEnd}`)
  }
}
