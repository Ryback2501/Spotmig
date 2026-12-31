import type { Clock } from '../../src/spotify/clock.ts'

export class SimulatedClock implements Clock {
  private milliseconds = 0

  now(): number {
    return this.milliseconds
  }

  sleep(milliseconds: number): Promise<void> {
    this.milliseconds += milliseconds
    return Promise.resolve()
  }
}
