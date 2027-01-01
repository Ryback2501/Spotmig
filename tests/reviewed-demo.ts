import { migrationPlan } from '../src/engine/migration-plan.ts'
import type { MigrationUpdate } from '../src/engine/progress-update.ts'
import { CATEGORY_NAMES } from '../src/engine/source-snapshot.ts'
import type { DemoOptions } from '../src/fake/demo-spotify.ts'
import { demoParts } from './demo-parts.ts'
import { selectionOf } from './small-snapshot.ts'

export const EVERYTHING = selectionOf(['road-trip', 'short-list', 'focus'], CATEGORY_NAMES)
export const FINAL_FIGURES = {
  migratedCount: 495,
  skippedCount: 3,
  failedCount: 0,
  totalCount: 498,
}

export async function connectedDemo(problem: DemoOptions['problem'] = null) {
  const parts = demoParts({ problem })
  await parts.accountConnections.connect('SOURCE')
  await parts.accountConnections.connect('DESTINATION')
  return parts
}

export async function reviewedDemo(problem: DemoOptions['problem'] = null) {
  const parts = await connectedDemo(problem)
  const { migrationRun, snapshotJob, updates } = parts
  await snapshotJob.run()
  const snapshot = await snapshotJob.snapshot()
  const migrationUpdates = (): readonly MigrationUpdate[] =>
    updates.filter((update) => update.phase === 'migration')
  return {
    ...parts,
    snapshot,
    migrationUpdates,
    latestUpdate: () => migrationUpdates().at(-1),
    waits: () => migrationUpdates().filter(({ state }) => state.state === 'waiting-rate-limit'),
    run: (selection = EVERYTHING) => migrationRun.run(migrationPlan(snapshot, selection), 'fast'),
    retry: () => migrationRun.retry(migrationPlan(snapshot, EVERYTHING), 'fast'),
    report: () => migrationRun.report(migrationPlan(snapshot, EVERYTHING)),
    resume: () => migrationRun.resume(migrationPlan(snapshot, EVERYTHING), 'fast'),
  }
}
