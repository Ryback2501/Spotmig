import type { CategoryEntry } from './snapshot-storage.ts'

export function entriesInSavingOrder(entries: readonly CategoryEntry[]): readonly CategoryEntry[] {
  throw new Error(`not implemented: order of ${entries.length} entries`)
}
