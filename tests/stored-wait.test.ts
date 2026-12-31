import { describe, expect, it, vi } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'

describe('StoredWait', () => {
  it('stores when the wait ends before any time passes', async () => {
    const clock = new SimulatedClock()
    const jobStorage = new MemoryJobStorage()
    await clock.sleep(200)

    await new StoredWait(clock, jobStorage).start(7000, 'connection-problem')

    expect(await jobStorage.wait()).toEqual({ end: 7200, reason: 'connection-problem' })
    expect(clock.now()).toBe(200)
  })

  it('waits until the stored time, and only once', async () => {
    const clock = new SimulatedClock()
    const storedWait = new StoredWait(clock, new MemoryJobStorage())
    await storedWait.start(7000, 'connection-problem')

    await storedWait.waitOut()
    await clock.sleep(500)
    await storedWait.waitOut()

    expect(clock.now()).toBe(7500)
  })

  it('waits only for what is left when a fresh one continues', async () => {
    const clock = new SimulatedClock()
    const jobStorage = new MemoryJobStorage()
    await new StoredWait(clock, jobStorage).start(600_000, 'rate-limit')
    await clock.sleep(300_000)

    await new StoredWait(clock, jobStorage).waitOut()

    expect(clock.now()).toBe(600_000)
  })

  it('tells when a wait for a rate limit starts and ends, also when a fresh one continues', async () => {
    const clock = new SimulatedClock()
    const jobStorage = new MemoryJobStorage()
    await new StoredWait(clock, jobStorage).start(7000, 'rate-limit')
    await clock.sleep(1000)
    const listener = {
      rateLimitStarted: vi.fn(() => Promise.resolve()),
      rateLimitEnded: vi.fn(() => {
        expect(clock.now()).toBe(7000)
        return Promise.resolve()
      }),
    }
    const freshWait = new StoredWait(clock, jobStorage, listener)

    await freshWait.waitOut()
    await freshWait.start(500, 'connection-problem')
    await freshWait.waitOut()

    expect(listener.rateLimitStarted.mock.calls).toEqual([[7000]])
    expect(listener.rateLimitEnded).toHaveBeenCalledOnce()
  })

  it('does not wait when nothing is stored', async () => {
    const clock = new SimulatedClock()

    await new StoredWait(clock, new MemoryJobStorage()).waitOut()

    expect(clock.now()).toBe(0)
  })
})
