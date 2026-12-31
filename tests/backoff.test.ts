import { expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { Backoff } from '../src/spotify/backoff.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'

it.each([
  [1, 500],
  [2, 1000],
  [4, 4000],
])('stores, after attempt %i, half of its longest wait: %i ms', async (attemptNumber, waitEnd) => {
  const clock = new SimulatedClock()
  const jobStorage = new MemoryJobStorage()
  const backoff = new Backoff(new StoredWait(clock, jobStorage), () => 0.5)

  await backoff.start(attemptNumber, 'connection-problem')

  expect(await jobStorage.wait()).toEqual({ end: waitEnd, reason: 'connection-problem' })
  expect(clock.now()).toBe(0)
})
