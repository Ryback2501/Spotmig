import { describe, expect, it } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { migrationPlan } from '../src/engine/migration-plan.ts'
import type { MigrationUpdate } from '../src/engine/progress-update.ts'
import { CATEGORY_NAMES } from '../src/engine/source-snapshot.ts'
import { demoParts } from './demo-parts.ts'
import { selectionOf } from './small-snapshot.ts'

const EVERYTHING = selectionOf(['road-trip', 'short-list', 'focus'], CATEGORY_NAMES)

async function finishedMigration() {
  const { accountConnections, clock, migrationRun, snapshotJob, updates } = demoParts()
  await accountConnections.connect('SOURCE')
  await accountConnections.connect('DESTINATION')
  await snapshotJob.run()
  const plan = migrationPlan(await snapshotJob.snapshot(), EVERYTHING)
  const startTime = clock.now()
  const outcome = await migrationRun.start(plan, 'fast')
  return {
    outcome,
    elapsedMilliseconds: clock.now() - startTime,
    migrationUpdates: updates.filter((update) => update.phase === 'migration'),
  }
}

function jobLine({ jobFigures, state }: MigrationUpdate): string {
  const { migratedCount, skippedCount, failedCount, totalCount } = jobFigures
  return `${migratedCount} migrated, ${skippedCount} skipped, ${failedCount} failed of ${totalCount} · ${state.state}`
}

describe('MigrationRun', () => {
  it('migrates the whole demo library in about 20 seconds', async () => {
    const { outcome, elapsedMilliseconds, migrationUpdates } = await finishedMigration()

    expect(outcome).toEqual({ status: 'finished' })
    expect(elapsedMilliseconds).toBeGreaterThan(17_000)
    expect(elapsedMilliseconds).toBeLessThan(23_000)
    expect(migrationUpdates.map(jobLine).at(0)).toBe(
      '0 migrated, 0 skipped, 0 failed of 498 · running',
    )
    expect(migrationUpdates.map(jobLine).at(-1)).toBe(
      '495 migrated, 3 skipped, 0 failed of 498 · finished',
    )
    expect(migrationUpdates.at(-1)?.steps.every(({ isProcessed }) => isProcessed)).toBe(true)
  })

  it('reports the same figures as the simulator, in the same order', async () => {
    const { migrationUpdates } = await finishedMigration()

    const report = await simulationReport(['migrate', '--progress'])
    const simulatedLines = report
      .split('\n')
      .filter((line) => line.includes(' failed of 498 · '))
      .map((line) => line.replace(/ · \d+% /, ' '))
    expect([...new Set(migrationUpdates.map(jobLine))]).toEqual(simulatedLines)
  })
})
