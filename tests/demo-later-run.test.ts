import { describe, expect, it } from 'vitest'

import { hasUnprocessedItems, jobLibrary } from '../src/engine/job-library.ts'
import { migrationPlan } from '../src/engine/migration-plan.ts'
import { reviewedDemo } from './reviewed-demo.ts'
import { selectionOf } from './small-snapshot.ts'

async function demoAfterFirstRun(playlistId: string, problem: 'refused-item' | null = null) {
  const demo = await reviewedDemo(problem)
  expect(await demo.run(selectionOf([playlistId]))).toEqual({ status: 'finished' })
  const library = await jobLibrary(demo.snapshot, demo.migrationStorage)
  return { ...demo, library, restPlan: migrationPlan(demo.snapshot, library.unprocessed) }
}

describe('a later run of a demo migration', () => {
  it('has everything that the first run did not process', async () => {
    const { library, restPlan } = await demoAfterFirstRun('short-list')

    expect(hasUnprocessedItems(library)).toBe(true)
    expect(restPlan.itemCount).toBe(493)
    expect(restPlan.skippedEntries).toHaveLength(3)
  })

  it('reports only what it migrated, and leaves nothing for another run', async () => {
    const { library, migrationRun, migrationStorage, restPlan } =
      await demoAfterFirstRun('short-list')

    expect(await migrationRun.run(restPlan, 'fast')).toEqual({ status: 'finished' })

    const report = await migrationRun.report(restPlan)
    expect(report.figures).toEqual({
      migratedCount: 490,
      skippedCount: 3,
      failedCount: 0,
      totalCount: 493,
    })
    expect(report.playlists.map(({ name }) => name)).toEqual(['Road trip', 'Focus'])
    expect(await migrationStorage.copyIds()).toHaveLength(3)
    expect(hasUnprocessedItems(await jobLibrary(library.snapshot, migrationStorage))).toBe(false)
  })

  it('cannot retry what failed in the first run', async () => {
    const { migrationRun, report, restPlan } = await demoAfterFirstRun('road-trip', 'refused-item')
    expect(await report()).toMatchObject({ figures: { failedCount: 1 }, canRetry: true })

    await migrationRun.run(restPlan, 'fast')

    expect(await migrationRun.report(restPlan)).toMatchObject({
      figures: { failedCount: 0 },
      canRetry: false,
    })
  })
})
