import type { MigrationJob } from './migration.ts'
import type { Figures } from './progress-figures.ts'
import { migratableCount, type SnapshotEntry } from './snapshot-entries.ts'
import { inCopyOrder } from './snapshot-playlists.ts'
import type { CategoryName } from './source-snapshot.ts'

export type StepContainer =
  | {
      readonly kind: 'playlist' | 'skipped-playlist'
      readonly id: string
      readonly name: string
    }
  | { readonly kind: 'category'; readonly name: CategoryName }

export interface JobStep {
  readonly container: StepContainer
  readonly migratableCount: number
  readonly figures: Figures
  readonly isProcessed: boolean
}

function unprocessedStep(container: StepContainer, entries: readonly SnapshotEntry[]): JobStep {
  return {
    container,
    migratableCount: migratableCount(entries),
    figures: { migratedCount: 0, skippedCount: 0, failedCount: 0, totalCount: entries.length },
    isProcessed: false,
  }
}

export function isSameContainer(one: StepContainer, other: StepContainer): boolean {
  return one.kind === 'category' || other.kind === 'category'
    ? one.kind === other.kind && one.name === other.name
    : one.id === other.id
}

export function unprocessedSteps({ playlists, categories }: MigrationJob): readonly JobStep[] {
  return [
    ...inCopyOrder(playlists).flatMap((snapshotPlaylist) => {
      const { id, name } = snapshotPlaylist.playlist
      switch (snapshotPlaylist.kind) {
        case 'to-copy':
          return [unprocessedStep({ kind: 'playlist', id, name }, snapshotPlaylist.entries)]
        case 'to-follow':
          return []
        case 'skipped':
          return [unprocessedStep({ kind: 'skipped-playlist', id, name }, [])]
      }
    }),
    ...categories.map(({ name, entries }) => unprocessedStep({ kind: 'category', name }, entries)),
  ]
}

export function runningStep(steps: readonly JobStep[]): JobStep | null {
  const remainingSteps = steps.filter(
    ({ container, isProcessed }) => container.kind !== 'skipped-playlist' && !isProcessed,
  )
  return remainingSteps[0] ?? null
}
