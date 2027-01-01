import { isEmptyPlan, migrationPlan } from './migration-plan.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { Selection } from './selection.ts'
import { CATEGORY_NAMES, type SourceSnapshot } from './source-snapshot.ts'

export interface JobLibrary {
  readonly snapshot: SourceSnapshot
  readonly unprocessed: Selection
}

export async function jobLibrary(
  snapshot: SourceSnapshot,
  migrationStorage: MigrationStorage,
): Promise<JobLibrary> {
  const processedIds = await migrationStorage.processedPlaylistIds()
  const results = await Promise.all(
    CATEGORY_NAMES.map((name) => migrationStorage.categoryResult(name)),
  )
  const playlistIds = snapshot.playlists.map(({ playlist }) => playlist.id)
  return {
    snapshot,
    unprocessed: {
      playlistIds: new Set(playlistIds.filter((id) => !processedIds.includes(id))),
      categoryNames: new Set(CATEGORY_NAMES.filter((_name, index) => results[index] === null)),
    },
  }
}

export function hasUnprocessedItems({ snapshot, unprocessed }: JobLibrary): boolean {
  return !isEmptyPlan(migrationPlan(snapshot, unprocessed))
}
