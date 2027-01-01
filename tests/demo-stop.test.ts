import { expect, it, vi } from 'vitest'

import { FINAL_FIGURES, reviewedDemo } from './reviewed-demo.ts'

const FIRST_ADDITION_COUNT = 12
const ROAD_TRIP_FIGURES = { migratedCount: 248, skippedCount: 2, failedCount: 0, totalCount: 250 }
const SIGN_IN_PAUSE = { state: 'sign-in-needed', roles: ['DESTINATION'] }

it.each([
  ['connection', { state: 'paused-connection' }],
  ['forbidden', { state: 'paused-forbidden', role: 'DESTINATION' }],
  ['error', { state: 'paused-error', status: 400 }],
] as const)(
  'the demo problem "%s" stops the migration until it ends, and resuming finishes it',
  async (problem, pause) => {
    const { demoSpotify, latestUpdate, resume, run } = await reviewedDemo(problem)

    expect(await run()).toEqual({ status: 'paused', pause })
    expect(latestUpdate()).toMatchObject({
      state: pause,
      jobFigures: { migratedCount: FIRST_ADDITION_COUNT },
    })
    expect(await resume()).toEqual({ status: 'paused', pause })

    demoSpotify.endProblem()

    expect(await resume()).toEqual({ status: 'finished' })
    expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
    expect(latestUpdate()?.steps[2]).toMatchObject({
      container: { name: 'Road trip' },
      figures: ROAD_TRIP_FIGURES,
    })
  },
)

it('the demo problem "connection" stops the migration after a few tries', async () => {
  const { clock, run, waits } = await reviewedDemo('connection')
  const startTime = clock.now()

  expect(await run()).toEqual({ status: 'paused', pause: { state: 'paused-connection' } })

  expect(clock.now() - startTime).toBeGreaterThan(10_000)
  expect(clock.now() - startTime).toBeLessThan(25_000)
  expect(waits()).toEqual([])
})

it('the demo problem "sign-in" stops the migration until DESTINATION signs in again', async () => {
  const parts = await reviewedDemo('sign-in')
  const { accountConnections, demoSpotify, latestUpdate, resume, run, tokenStorageByRole } = parts

  expect(await run()).toEqual({ status: 'paused', pause: SIGN_IN_PAUSE })
  expect(latestUpdate()).toMatchObject({
    state: SIGN_IN_PAUSE,
    jobFigures: { migratedCount: FIRST_ADDITION_COUNT },
  })
  expect(await tokenStorageByRole.DESTINATION.tokens()).toBeNull()
  demoSpotify.endProblem()
  expect(await resume()).toEqual({ status: 'paused', pause: SIGN_IN_PAUSE })

  await accountConnections.signInAgain('DESTINATION')

  expect(await resume()).toEqual({ status: 'finished' })
  expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
  expect(latestUpdate()?.steps[2]).toMatchObject({
    container: { name: 'Road trip' },
    figures: ROAD_TRIP_FIGURES,
  })
})

it('the demo problem "suspended" applies the second add, and waits until the answer is lost', async () => {
  const { demoSpotify, latestUpdate, run, storedDemo } = await reviewedDemo('suspended')
  const ended = vi.fn()

  const outcome = run().finally(ended)
  await vi.waitFor(async () => {
    const { struckProblems } = await storedDemo.demoStorage.history()
    expect(struckProblems).toEqual(['suspended'])
  })
  await new Promise(setImmediate)

  const { writes } = await storedDemo.demoStorage.history()
  expect(writes.filter(({ url }) => url.endsWith('/items'))).toHaveLength(2)
  expect(latestUpdate()?.jobFigures.migratedCount).toBe(FIRST_ADDITION_COUNT)
  expect(ended).not.toHaveBeenCalled()

  demoSpotify.loseAnswer()

  expect(await outcome).toEqual({ status: 'finished' })
  expect(latestUpdate()?.jobFigures).toEqual(FINAL_FIGURES)
})
