import type { Clock } from './clock.ts'
import type { UserPause } from './user-pause.ts'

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

  sleep(milliseconds: number): Promise<void> {
    const parts = [this.userPause, milliseconds].length
    return Promise.reject(new Error(`not implemented: a pausable wait with ${parts} parts`))
  }
}
