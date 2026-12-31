import type { Clock } from './clock.ts'
import type { UserPause } from './user-pause.ts'

const LONGEST_SLEEP_MILLISECONDS = 1000
const LONGEST_POSTPONED_WAIT_MILLISECONDS = 10_000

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
      const remainingMilliseconds = sleepEnd - this.now()
      this.stopIfPaused(remainingMilliseconds)
      await this.clock.sleep(Math.min(remainingMilliseconds, LONGEST_SLEEP_MILLISECONDS))
    }
  }

  private stopIfPaused(remainingMilliseconds: number): void {
    if (remainingMilliseconds > LONGEST_POSTPONED_WAIT_MILLISECONDS) {
      this.userPause.stopEvenIfPostponed()
    } else {
      this.userPause.stopIfRequested()
    }
  }
}
