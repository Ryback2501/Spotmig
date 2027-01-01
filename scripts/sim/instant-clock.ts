import type { Clock } from '../../src/spotify/clock.ts'

export class InstantClock implements Clock {
  now(): number {
    return Date.now()
  }

  sleep(): Promise<void> {
    return Promise.resolve()
  }
}
