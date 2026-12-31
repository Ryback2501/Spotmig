import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'

describe('StoredWait', () => {
  it('stores when the wait ends before any time passes', async () => {
    const clock = new SimulatedClock()
    const jobStorage = new MemoryJobStorage()
    await clock.sleep(200)

    await new StoredWait(clock, jobStorage).start(7000)

    expect(await jobStorage.waitEnd()).toBe(7200)
    expect(clock.now()).toBe(200)
  })

  it('waits until the stored time, and only once', async () => {
    const clock = new SimulatedClock()
    const storedWait = new StoredWait(clock, new MemoryJobStorage())
    await storedWait.start(7000)

    await storedWait.waitOut()
    await clock.sleep(500)
    await storedWait.waitOut()

    expect(clock.now()).toBe(7500)
  })

  it('waits only for what is left when a fresh one continues', async () => {
    const clock = new SimulatedClock()
    const jobStorage = new MemoryJobStorage()
    await new StoredWait(clock, jobStorage).start(600_000)
    await clock.sleep(300_000)

    await new StoredWait(clock, jobStorage).waitOut()

    expect(clock.now()).toBe(600_000)
  })

  it('does not wait when nothing is stored', async () => {
    const clock = new SimulatedClock()

    await new StoredWait(clock, new MemoryJobStorage()).waitOut()

    expect(clock.now()).toBe(0)
  })
})
