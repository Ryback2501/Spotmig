import type { Clock } from './clock.ts'

export class SystemClock implements Clock {
  now(): number {
    return Date.now()
  }

  sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, milliseconds)
    })
  }
}
