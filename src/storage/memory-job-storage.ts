import type { WaitStorage } from '../spotify/stored-wait.ts'

export class MemoryJobStorage implements WaitStorage {
  private savedWaitEnd: number | null = null

  waitEnd(): Promise<number | null> {
    return Promise.resolve(this.savedWaitEnd)
  }

  saveWaitEnd(time: number): Promise<void> {
    this.savedWaitEnd = time
    return Promise.resolve()
  }
}
