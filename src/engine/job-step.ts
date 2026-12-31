import type { MigrationJob } from './migration.ts'
import type { Figures } from './progress-figures.ts'
import { migratableCount, type SnapshotEntry } from './snapshot-entries.ts'
import type { CategoryName } from './source-snapshot.ts'

export type StepContainer =
  | { readonly kind: 'playlist'; readonly id: string; readonly name: string }
  | { readonly kind: 'category'; readonly name: CategoryName }

export interface JobStep {
  readonly container: StepContainer
  readonly migratableCount: number
  readonly figures: Figures
}

function unprocessedStep(container: StepContainer, entries: readonly SnapshotEntry[]): JobStep {
  return {
    container,
    migratableCount: migratableCount(entries),
    figures: { migratedCount: 0, skippedCount: 0, failedCount: 0, totalCount: entries.length },
  }
}

export function isSameContainer(one: StepContainer, other: StepContainer): boolean {
  return one.kind === 'playlist' && other.kind === 'playlist'
    ? one.id === other.id
    : one.kind === other.kind && one.name === other.name
}

export function unprocessedSteps({ playlists, categories }: MigrationJob): readonly JobStep[] {
  return [
    ...playlists.flatMap((snapshotPlaylist) => {
      if (snapshotPlaylist.kind !== 'to-copy') {
        return []
      }
      const { id, name } = snapshotPlaylist.playlist
      return [unprocessedStep({ kind: 'playlist', id, name }, snapshotPlaylist.entries)]
    }),
    ...categories.map(({ name, entries }) => unprocessedStep({ kind: 'category', name }, entries)),
  ]
}
