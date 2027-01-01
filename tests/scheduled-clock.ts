import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'

interface ScheduledAction {
  readonly time: number
  readonly act: () => void
}

export class ScheduledClock extends SimulatedClock {
  private scheduledActions: readonly ScheduledAction[] = []

  schedule(milliseconds: number, act: () => void): void {
    const time = this.now() + milliseconds
    this.scheduledActions = [...this.scheduledActions, { time, act }]
  }

  override async sleep(milliseconds: number): Promise<void> {
    await super.sleep(milliseconds)
    const dueActions = this.scheduledActions.filter(({ time }) => time <= this.now())
    this.scheduledActions = this.scheduledActions.filter(({ time }) => time > this.now())
    dueActions.forEach(({ act }) => {
      act()
    })
  }
}
