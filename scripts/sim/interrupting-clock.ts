import type { Clock } from '../../src/spotify/clock.ts'
import { SimulatedInterruption } from './interrupting-http-client.ts'

export class InterruptingClock implements Clock {
  private readonly clock: Clock

  constructor(clock: Clock) {
    this.clock = clock
  }

  now(): number {
    return this.clock.now()
  }

  async sleep(milliseconds: number): Promise<void> {
    await this.clock.sleep(Math.floor(milliseconds / 2))
    throw new SimulatedInterruption(`Interrupted at ${this.now()} ms, during a wait`)
  }
}
