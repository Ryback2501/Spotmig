import type { CategoryResult } from '../../src/engine/category-result.ts'
import { type LikedOrder, LibraryMigration } from '../../src/engine/library-migration.ts'
import type { PlannedCategory } from '../../src/engine/migration-plan.ts'
import type { MigrationStorage } from '../../src/engine/migration-storage.ts'
import { PlaylistMigration } from '../../src/engine/playlist-migration.ts'
import type { PlaylistVerification } from '../../src/engine/playlist-verification.ts'
import type { CategoryName } from '../../src/engine/source-snapshot.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import { DestinationClient } from '../../src/spotify/destination-client.ts'
import { MemoryMigrationStorage } from '../../src/storage/memory-migration-storage.ts'
import { jobLines, type MigrationJob } from './migrate-report.ts'
import type { Print, SimulatedSpotify } from './simulated-spotify.ts'

interface SelectedJobs {
  readonly jobs: readonly MigrationJob[]
  readonly likedOrder: LikedOrder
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

export async function runJobs(
  { jobs, likedOrder }: SelectedJobs,
  { httpClient, clock }: SimulatedSpotify,
  print: Print,
): Promise<void> {
  const destinationClient = new DestinationClient(httpClient, demoDestination().accessToken)
  const migrationStorage = new MemoryMigrationStorage()
  const playlistMigration = new PlaylistMigration(destinationClient, migrationStorage)
  const libraryMigration = new LibraryMigration(destinationClient, migrationStorage, clock)
  for (const job of jobs) {
    const earlierIds = await migrationStorage.processedPlaylistIds()
    const earlierResults = await resultByCategory(job.categories, migrationStorage)
    await playlistMigration.run(job.playlists)
    await libraryMigration.run(job.categories, likedOrder)
    const processedIds = await migrationStorage.processedPlaylistIds()
    const newIds = processedIds.filter((id) => !earlierIds.includes(id))
    const newCategories = job.categories.filter(({ name }) => !earlierResults.has(name))
    const verifications = await verificationById(newIds, migrationStorage)
    const results = await resultByCategory(newCategories, migrationStorage)
    jobLines(job, verifications, results).forEach(print)
  }
}
