import type { Clock } from '../../src/spotify/clock.ts'

export class SimulatedClock implements Clock {
  now(): number {
    throw new Error('not implemented: simulated time')
  }

  sleep(milliseconds: number): Promise<void> {
    return Promise.reject(new Error(`not implemented: sleep ${milliseconds}`))
  }
}
