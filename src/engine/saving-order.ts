import type { CategoryEntry } from './snapshot-storage.ts'

function addedTime({ addedAt }: CategoryEntry): number {
  return addedAt === null ? 0 : Date.parse(addedAt)
}

export function entriesInSavingOrder(entries: readonly CategoryEntry[]): readonly CategoryEntry[] {
  return entries.toReversed().toSorted((one, other) => addedTime(one) - addedTime(other))
}
