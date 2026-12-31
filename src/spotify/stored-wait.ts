import type { Clock } from './clock.ts'

export type WaitReason = 'rate-limit' | 'connection-problem'

export interface Wait {
  readonly end: number
  readonly reason: WaitReason
}

export interface WaitStorage {
  wait(): Promise<Wait | null>
  saveWait(wait: Wait): Promise<void>
}

export interface RateLimitListener {
  rateLimitStarted(until: number): Promise<void>
  rateLimitEnded(): Promise<void>
}

export class StoredWait {
  private readonly clock: Clock
  private readonly waitStorage: WaitStorage
  private readonly rateLimitListener: RateLimitListener | undefined

  constructor(clock: Clock, waitStorage: WaitStorage, rateLimitListener?: RateLimitListener) {
    this.clock = clock
    this.waitStorage = waitStorage
    this.rateLimitListener = rateLimitListener
  }

  start(milliseconds: number, reason: WaitReason): Promise<void> {
    return this.waitStorage.saveWait({ end: this.clock.now() + milliseconds, reason })
  }

  async waitOut(): Promise<void> {
    const wait = await this.waitStorage.wait()
    if (wait === null || wait.end <= this.clock.now()) {
      return
    }
    const listener = wait.reason === 'rate-limit' ? this.rateLimitListener : undefined
    await listener?.rateLimitStarted(wait.end)
    await this.clock.sleep(wait.end - this.clock.now())
    await listener?.rateLimitEnded()
  }
}
