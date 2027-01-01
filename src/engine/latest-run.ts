import type { LikedOrder } from './library-migration.ts'
import { migrationPlan } from './migration-plan.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { MigrationJob } from './migration.ts'
import type { CategoryName, SourceSnapshot } from './source-snapshot.ts'

type RunKind = 'migration' | 'retry'

export interface LatestRun {
  readonly kind: RunKind
  readonly playlistIds: readonly string[]
  readonly categoryNames: readonly CategoryName[]
  readonly likedOrder: LikedOrder
  readonly hasEnded: boolean
}

export interface ChosenMigration {
  readonly job: MigrationJob
  readonly likedOrder: LikedOrder
}

export function newRun(
  kind: RunKind,
  { playlists, categories }: MigrationJob,
  likedOrder: LikedOrder,
): LatestRun {
  return {
    kind,
    playlistIds: playlists.map(({ playlist }) => playlist.id),
    categoryNames: categories.map(({ name }) => name),
    likedOrder,
    hasEnded: false,
  }
}

export async function latestMigration(
  snapshot: SourceSnapshot,
  migrationStorage: MigrationStorage,
): Promise<ChosenMigration | null> {
  const latestRun = await migrationStorage.latestRun()
  if (latestRun === null) {
    return null
  }
  const { playlistIds, categoryNames, likedOrder } = latestRun
  const selection = { playlistIds: new Set(playlistIds), categoryNames: new Set(categoryNames) }
  return { job: migrationPlan(snapshot, selection), likedOrder }
}
