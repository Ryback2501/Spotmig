import { describe, expect, it } from 'vitest'

import { entriesInSavingOrder } from '../src/engine/saving-order.ts'
import type { CategoryEntry } from '../src/engine/snapshot-storage.ts'
import { categoryOf } from './small-snapshot.ts'

function entriesAdded(...dates: readonly (string | null)[]): readonly CategoryEntry[] {
  return categoryOf(dates.length).entries.map((entry, index) => ({
    ...entry,
    addedAt: dates[index] ?? null,
  }))
}

function positions(entries: readonly CategoryEntry[]): readonly number[] {
  return entries.map(({ position }) => position)
}

describe('entriesInSavingOrder', () => {
  it('goes from the oldest entry to the newest, wherever SOURCE lists them', () => {
    const entries = entriesAdded(
      '2026-03-01T10:00:00Z',
      '2026-01-01T10:00:00Z',
      '2026-02-01T10:00:00Z',
      '2025-12-31T23:59:59Z',
    )

    expect(positions(entriesInSavingOrder(entries))).toEqual([3, 1, 2, 0])
  })

  it('goes from last to first among entries added at the same time', () => {
    const entries = entriesAdded(
      '2026-02-01T10:00:00Z',
      '2026-01-01T10:00:00Z',
      '2026-01-01T10:00:00Z',
      '2026-01-01T10:00:00Z',
    )

    expect(positions(entriesInSavingOrder(entries))).toEqual([3, 2, 1, 0])
  })

  it('goes from last to first when there are no dates', () => {
    expect(positions(entriesInSavingOrder(entriesAdded(null, null, null)))).toEqual([2, 1, 0])
  })
})
