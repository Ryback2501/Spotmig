import type { Clock } from '../../src/spotify/clock.ts'
import { SimulatedInterruption } from './interruption-point.ts'

export class InterruptingClock implements Clock {
  private readonly clock: Clock
  private hasInterrupted = false

  constructor(clock: Clock) {
    this.clock = clock
  }

  now(): number {
    return this.clock.now()
  }

  async sleep(milliseconds: number): Promise<void> {
    if (this.hasInterrupted) {
      return this.clock.sleep(milliseconds)
    }
    this.hasInterrupted = true
    await this.clock.sleep(Math.floor(milliseconds / 2))
    throw new SimulatedInterruption(`Interrupted at ${this.now()} ms, during a wait`)
  }
}
