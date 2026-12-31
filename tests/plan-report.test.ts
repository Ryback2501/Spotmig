import { describe, expect, it } from 'vitest'

import { planLines } from '../scripts/sim/plan-report.ts'
import { migrationPlan } from '../src/engine/migration-plan.ts'
import { selectionOf, snapshotOf, unavailableEntry } from './small-snapshot.ts'

describe('the printed plan', () => {
  it('says there is nothing to migrate when every selected item is skipped', () => {
    const snapshot = snapshotOf([], {
      likedSongs: { status: 'complete', entries: [unavailableEntry(0)] },
    })

    expect(planLines(migrationPlan(snapshot, selectionOf([], ['likedSongs'])))).toEqual([
      '- Liked Songs: 1 entries, 0 migratable, 1 skipped',
      'Total: 1 items (0 playlist entries), 0 migratable, 1 skipped',
      'Liked Songs #0 (unavailable item): unavailable',
      'Nothing to migrate',
    ])
  })
})
