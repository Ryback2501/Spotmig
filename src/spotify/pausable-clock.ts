import type { Clock } from './clock.ts'
import type { UserPause } from './user-pause.ts'

const LONGEST_SLEEP_MILLISECONDS = 1000

export class PausableClock implements Clock {
  private readonly clock: Clock
  private readonly userPause: UserPause

  constructor(clock: Clock, userPause: UserPause) {
    this.clock = clock
    this.userPause = userPause
  }

  now(): number {
    return this.clock.now()
  }

  async sleep(milliseconds: number): Promise<void> {
    const sleepEnd = this.now() + milliseconds
    while (this.now() < sleepEnd) {
      this.userPause.stopIfRequested()
      await this.clock.sleep(Math.min(sleepEnd - this.now(), LONGEST_SLEEP_MILLISECONDS))
    }
  }
}
