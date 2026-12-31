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
    return this.waitStorage.saveWaitEnd(this.clock.now() + milliseconds)
  }

  async waitOut(): Promise<void> {
    const remainingMilliseconds = ((await this.waitStorage.waitEnd()) ?? 0) - this.clock.now()
    if (remainingMilliseconds > 0) {
      await this.clock.sleep(remainingMilliseconds)
    }
  }
}
