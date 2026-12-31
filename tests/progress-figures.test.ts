import { describe, expect, it } from 'vitest'

import {
  type Figures,
  percentage,
  processedCount,
  totalFigures,
} from '../src/engine/progress-figures.ts'

function figures(
  migratedCount: number,
  skippedCount: number,
  failedCount: number,
  totalCount: number,
): Figures {
  return { migratedCount, skippedCount, failedCount, totalCount }
}

describe('the figures of the progress', () => {
  it('counts what was migrated, skipped or failed as processed', () => {
    expect(processedCount(figures(5, 2, 1, 10))).toBe(8)
  })

  it.each([
    [figures(0, 0, 0, 498), 0],
    [figures(1, 0, 0, 3), 33],
    [figures(1, 1, 0, 3), 66],
    [figures(29, 0, 0, 100), 29],
    [figures(57, 0, 0, 100), 57],
    [figures(495, 1, 1, 498), 99],
    [figures(495, 2, 1, 498), 100],
    [figures(0, 0, 0, 0), 100],
  ])('rounds the percentage of %j down to %i', (countedFigures, expectedPercentage) => {
    expect(percentage(countedFigures)).toBe(expectedPercentage)
  })

  it('adds the figures of every step', () => {
    expect(totalFigures([figures(5, 2, 1, 10), figures(1, 0, 0, 4)])).toEqual(figures(6, 2, 1, 14))
    expect(totalFigures([])).toEqual(figures(0, 0, 0, 0))
  })
})
