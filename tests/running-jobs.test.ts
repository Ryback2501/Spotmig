import { expect, it } from 'vitest'

import { RunningJobs } from '../src/browser/running-jobs.ts'

class MemoryLocks {
  private readonly heldNames: string[] = []

  async request(name: string, _options: LockOptions, granted: () => Promise<void>): Promise<void> {
    this.heldNames.push(name)
    await granted()
    this.heldNames.splice(this.heldNames.indexOf(name), 1)
  }

  query(): Promise<LockManagerSnapshot> {
    return Promise.resolve({ held: this.heldNames.map((name) => ({ name })) })
  }
}

class StoppableWork {
  private readonly events = new EventTarget()
  readonly outcome = new Promise<string>((resolve) => {
    this.events.addEventListener('stop', () => {
      resolve('paused')
    })
  })

  stop(): void {
    this.events.dispatchEvent(new Event('stop'))
  }
}

it('tells every tab that a job runs, until it stops', async () => {
  const locks = new MemoryLocks()
  const runningJobs = new RunningJobs(locks)
  const runningJobsOfOtherTab = new RunningJobs(locks)
  const work = new StoppableWork()

  const markedWork = runningJobs.markDuring(work.outcome)
  const whileRunning = [
    await runningJobs.isAnyRunning(),
    await runningJobsOfOtherTab.isAnyRunning(),
  ]
  work.stop()
  const result = await markedWork

  expect(whileRunning).toEqual([true, true])
  expect(result).toBe('paused')
  expect(await runningJobs.isAnyRunning()).toBe(false)
  expect(await runningJobsOfOtherTab.isAnyRunning()).toBe(false)
})

it('is over when the job fails, and keeps its error', async () => {
  const runningJobs = new RunningJobs(new MemoryLocks())

  const markedWork = runningJobs.markDuring(Promise.reject(new Error('the storage is full')))

  await expect(markedWork).rejects.toThrow('the storage is full')
  expect(await runningJobs.isAnyRunning()).toBe(false)
})

it('goes on with the job when the browser refuses the lock', async () => {
  const refusal = new DOMException('no locks here', 'SecurityError')
  const runningJobs = new RunningJobs({
    request: () => Promise.reject(refusal),
    query: () => Promise.resolve({ held: [] }),
  })
  const work = new StoppableWork()

  const markedWork = runningJobs.markDuring(work.outcome)
  await Promise.allSettled([Promise.reject(refusal)])
  const isRunning = await runningJobs.isAnyRunning()
  work.stop()

  await expect(markedWork).resolves.toBe('paused')
  expect(isRunning).toBe(true)
})

it('still knows the jobs of its own tab without locks', async () => {
  const runningJobs = new RunningJobs(null)
  const work = new StoppableWork()

  const markedWork = runningJobs.markDuring(work.outcome)
  const isRunning = await runningJobs.isAnyRunning()
  work.stop()
  await markedWork

  expect(isRunning).toBe(true)
  expect(await runningJobs.isAnyRunning()).toBe(false)
})
