import type { FakeEntry } from './fake-account.ts'

export type EntriesChange = (entries: readonly FakeEntry[]) => readonly FakeEntry[]

export function entriesWithRegionalTracks(
  entries: readonly FakeEntry[],
  trackCount: number,
): readonly FakeEntry[] {
  throw new Error(`not implemented: ${trackCount} regional tracks of ${entries.length}`)
}

export function entriesWithReplacement(
  entries: readonly FakeEntry[],
  replacedIndex: number,
): readonly FakeEntry[] {
  throw new Error(`not implemented: replacement of ${replacedIndex} of ${entries.length}`)
}

export function entriesWithAddition(entries: readonly FakeEntry[]): readonly FakeEntry[] {
  throw new Error(`not implemented: addition to ${entries.length}`)
}
