import type { CategoryResult } from '../../src/engine/category-result.ts'
import type { MigrationJob } from '../../src/engine/migration.ts'
import type { PlannedCategory } from '../../src/engine/migration-plan.ts'
import type { MigrationStorage } from '../../src/engine/migration-storage.ts'
import type { PlaylistVerification } from '../../src/engine/playlist-verification.ts'
import type { CategoryName } from '../../src/engine/source-snapshot.ts'
import { jobLines } from './migrate-report.ts'

interface ProcessedWork {
  readonly playlistIds: readonly string[]
  readonly resultByCategory: ReadonlyMap<CategoryName, CategoryResult>
}

async function verificationById(
  playlistIds: readonly string[],
  migrationStorage: MigrationStorage,
): Promise<ReadonlyMap<string, PlaylistVerification | null>> {
  const verifications = await Promise.all(
    playlistIds.map(async (id) => [id, await migrationStorage.playlistVerification(id)] as const),
  )
  return new Map(verifications)
}

async function resultByCategory(
  categories: readonly PlannedCategory[],
  migrationStorage: MigrationStorage,
): Promise<ReadonlyMap<CategoryName, CategoryResult>> {
  const results = await Promise.all(
    categories.map(async ({ name }) => ({
      name,
      result: await migrationStorage.categoryResult(name),
    })),
  )
  return new Map(
    results.flatMap(({ name, result }) => (result === null ? [] : [[name, result] as const])),
  )
}

export async function processedWork(
  { categories }: MigrationJob,
  migrationStorage: MigrationStorage,
): Promise<ProcessedWork> {
  return {
    playlistIds: await migrationStorage.processedPlaylistIds(),
    resultByCategory: await resultByCategory(categories, migrationStorage),
  }
}

export async function newLines(
  job: MigrationJob,
  earlierWork: ProcessedWork,
  migrationStorage: MigrationStorage,
): Promise<readonly string[]> {
  const work = await processedWork(job, migrationStorage)
  const newIds = work.playlistIds.filter((id) => !earlierWork.playlistIds.includes(id))
  const newResults = [...work.resultByCategory].filter(
    ([name]) => !earlierWork.resultByCategory.has(name),
  )
  return jobLines(job, await verificationById(newIds, migrationStorage), new Map(newResults))
}

export async function processedLines(
  job: MigrationJob,
  migrationStorage: MigrationStorage,
): Promise<readonly string[]> {
  const { playlistIds, resultByCategory: results } = await processedWork(job, migrationStorage)
  return jobLines(job, await verificationById(playlistIds, migrationStorage), results)
}
