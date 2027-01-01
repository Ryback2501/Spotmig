import { describe, expect, it } from 'vitest'

import { migrationPlan } from '../src/engine/migration-plan.ts'
import type { MigrationUpdate } from '../src/engine/progress-update.ts'
import { CATEGORY_NAMES } from '../src/engine/source-snapshot.ts'
import type { DemoOptions } from '../src/fake/demo-spotify.ts'
import { demoParts } from './demo-parts.ts'
import { selectionOf } from './small-snapshot.ts'

const EVERYTHING = selectionOf(['road-trip', 'short-list', 'focus'], CATEGORY_NAMES)
const SHORT_LIST = selectionOf(['short-list'], [])
const FIRST_ADDITION_COUNT = 12
const FINAL_FIGURES = { migratedCount: 495, skippedCount: 3, failedCount: 0, totalCount: 498 }

async function connectedDemo(problem: DemoOptions['problem'] = null) {
  const parts = demoParts({ problem })
  await parts.accountConnections.connect('SOURCE')
  await parts.accountConnections.connect('DESTINATION')
  return parts
}

async function reviewedDemo(problem: DemoOptions['problem'] = null) {
  const parts = await connectedDemo(problem)
  const { clock, demoSpotify, migrationRun, snapshotJob, updates } = parts
  await snapshotJob.run()
  const snapshot = await snapshotJob.snapshot()
  const migrationUpdates = (): readonly MigrationUpdate[] =>
    updates.filter((update) => update.phase === 'migration')
  return {
    clock,
    demoSpotify,
    migrationRun,
    migrationUpdates,
    latestUpdate: () => migrationUpdates().at(-1),
    waits: () => migrationUpdates().filter(({ state }) => state.state === 'waiting-rate-limit'),
    run: (selection = EVERYTHING) => migrationRun.run(migrationPlan(snapshot, selection), 'fast'),
    resume: () => migrationRun.resume(migrationPlan(snapshot, EVERYTHING), 'fast'),
  }
}

function firstWaitStart([firstWait]: readonly MigrationUpdate[]): number {
  return firstWait?.state.state === 'waiting-rate-limit' ? firstWait.state.until - 2000 : NaN
}

describe('a pause by the user', () => {
  it('stops the migration within a second, and it goes on from there', async () => {
    const { clock, latestUpdate, migrationRun, migrationUpdates, resume, run } =
      await reviewedDemo()
    const pauseTime = clock.now() + 8000
    clock.schedule(8000, () => {
      migrationRun.pause()
    })

    const outcome = await run()

    expect(outcome).toEqual({ status: 'paused', pause: { state: 'paused' } })
    expect(clock.now()).toBeGreaterThanOrEqual(pauseTime)
    expect(clock.now()).toBeLessThanOrEqual(pauseTime + 1000)
    expect(latestUpdate()?.state).toEqual({ state: 'paused' })
    const pausedCount = latestUpdate()?.jobFigures.migratedCount ?? 0
    expect(pausedCount).toBeGreaterThan(0)
    expect(pausedCount).toBeLessThan(495)

    expect(await resume()).toEqual({ status: 'finished' })

    expect(latestUpdate()).toMatchObject({
      state: { state: 'finished' },
      jobFigures: FINAL_FIGURES,
    })
    const migratedCounts = migrationUpdates().map(({ jobFigures }) => jobFigures.migratedCount)
    expect(migratedCounts).toEqual(migratedCounts.toSorted((one, other) => one - other))
    expect(new Set(migrationUpdates().map(({ jobFigures }) => jobFigures.totalCount))).toEqual(
      new Set([498]),
    )
    expect(new Set(migrationUpdates().map(({ steps }) => steps.length))).toEqual(new Set([10]))
  })

  it('stops the snapshot within a second, and it goes on from there', async () => {
    const { clock, snapshotJob, updates } = await connectedDemo()
    const pauseTime = clock.now() + 5000
    clock.schedule(5000, () => {
      snapshotJob.pause()
    })

    const outcome = await snapshotJob.run()

    expect(outcome).toEqual({ status: 'paused', pause: { state: 'paused' } })
    expect(clock.now()).toBeLessThanOrEqual(pauseTime + 1000)
    expect(updates.at(-1)).toMatchObject({ state: { state: 'paused' }, totalCount: 9 })

    expect(await snapshotJob.run()).toEqual({ status: 'finished' })

    expect(updates.at(-1)).toMatchObject({ state: { state: 'finished' }, totalCount: 9 })
    expect(updates.at(-1)).toHaveProperty('readParts.length', 9)
  })

  it('does not stop a later run when it came too late for this one', async () => {
    const measuredDemo = await reviewedDemo()
    const startTime = measuredDemo.clock.now()
    await measuredDemo.run(SHORT_LIST)
    const runMilliseconds = measuredDemo.clock.now() - startTime
    const { clock, latestUpdate, migrationRun, run } = await reviewedDemo()
    clock.schedule(runMilliseconds, () => {
      migrationRun.pause()
    })

    expect(await run(SHORT_LIST)).toEqual({ status: 'finished' })
    expect(clock.now()).toBe(startTime + runMilliseconds)
    expect(await run()).toEqual({ status: 'finished' })

    expect(latestUpdate()?.state).toEqual({ state: 'finished' })
  })
})

describe('the demo problem "rate-limit"', () => {
  it('makes the second add wait 30 seconds, and the migration goes on by itself', async () => {
    const { clock, latestUpdate, run, waits } = await reviewedDemo('rate-limit')
    const startTime = clock.now()

    expect(await run()).toEqual({ status: 'finished' })

    expect(waits()).toHaveLength(1)
    expect(waits()[0]?.jobFigures.migratedCount).toBe(FIRST_ADDITION_COUNT)
    expect(clock.now() - startTime).toBeGreaterThan(47_000)
    expect(clock.now() - startTime).toBeLessThan(53_000)
    expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
  })

  it('lets a pause end the wait at once, and the rest of it is waited after resuming', async () => {
    const { clock, latestUpdate, migrationRun, resume, run, waits } =
      await reviewedDemo('rate-limit')
    clock.schedule(15_000, () => {
      migrationRun.pause()
    })
    const pauseTime = clock.now() + 15_000

    expect(await run()).toEqual({ status: 'paused', pause: { state: 'paused' } })

    expect(clock.now()).toBeLessThanOrEqual(pauseTime + 100)
    expect(latestUpdate()?.state).toEqual({ state: 'paused' })

    expect(await resume()).toEqual({ status: 'finished' })

    expect(waits()).toHaveLength(2)
    expect(waits()[1]?.state).toEqual(waits()[0]?.state)
    expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
  })
})

describe('the demo problem "rate-limit-repeated"', () => {
  it('makes the engine give up after about 10 seconds, until the migration is resumed', async () => {
    const { clock, demoSpotify, latestUpdate, resume, run, waits } =
      await reviewedDemo('rate-limit-repeated')

    const outcome = await run()

    const pause = { state: 'paused-rate-limit', notBefore: clock.now() + 2000 }
    expect(outcome).toEqual({ status: 'paused', pause })
    expect(latestUpdate()?.state).toEqual(pause)
    expect(waits()).toHaveLength(4)
    expect(clock.now() - firstWaitStart(waits())).toBeGreaterThan(9000)
    expect(clock.now() - firstWaitStart(waits())).toBeLessThan(11_000)
    expect(await resume()).toEqual({ status: 'refused', notBefore: pause.notBefore })

    await clock.sleep(2000)
    demoSpotify.endLimit()

    expect(await resume()).toEqual({ status: 'finished' })
    expect(waits()).toHaveLength(4)
    expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
  })
})

describe('an exhausted quota in the demo', () => {
  it('stops the migration until the time Spotify gave, with the problem "quota"', async () => {
    const { clock, demoSpotify, latestUpdate, resume, run, waits } = await reviewedDemo('quota')

    const outcome = await run()

    const pause = { state: 'quota-exhausted', notBefore: clock.now() + 60_000 }
    expect(outcome).toEqual({ status: 'paused', pause })
    expect(latestUpdate()).toMatchObject({
      state: pause,
      jobFigures: { migratedCount: FIRST_ADDITION_COUNT },
    })
    expect(waits()).toEqual([])
    await clock.sleep(59_999)
    expect(await resume()).toEqual({ status: 'refused', notBefore: pause.notBefore })

    await clock.sleep(1)
    demoSpotify.endLimit()

    expect(await resume()).toEqual({ status: 'finished' })
    expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
  })

  it('gives no time, with the problem "quota-unknown"', async () => {
    const { demoSpotify, latestUpdate, resume, run } = await reviewedDemo('quota-unknown')

    expect(await run()).toEqual({
      status: 'paused',
      pause: { state: 'quota-exhausted', notBefore: null },
    })

    demoSpotify.endLimit()

    expect(await resume()).toEqual({ status: 'finished' })
    expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
  })
})
