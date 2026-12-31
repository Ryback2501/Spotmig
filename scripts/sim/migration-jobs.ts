import type { CategoryResult } from '../../src/engine/category-result.ts'
import { type LikedOrder, LibraryMigration } from '../../src/engine/library-migration.ts'
import type { PlannedCategory } from '../../src/engine/migration-plan.ts'
import type { MigrationStorage } from '../../src/engine/migration-storage.ts'
import { type JobOutcome, PausableJob } from '../../src/engine/pausable-job.ts'
import { PlaylistMigration } from '../../src/engine/playlist-migration.ts'
import type { PlaylistVerification } from '../../src/engine/playlist-verification.ts'
import type { CategoryName } from '../../src/engine/source-snapshot.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import { DestinationClient } from '../../src/spotify/destination-client.ts'
import { MemoryMigrationStorage } from '../../src/storage/memory-migration-storage.ts'
import { jobLines, type MigrationJob } from './migrate-report.ts'
import { engineHttpClient, type SimulatedRun } from './simulated-spotify.ts'

interface SelectedJobs {
  readonly jobs: readonly MigrationJob[]
  readonly likedOrder: LikedOrder
}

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

async function processedWork(
  { categories }: MigrationJob,
  migrationStorage: MigrationStorage,
): Promise<ProcessedWork> {
  return {
    playlistIds: await migrationStorage.processedPlaylistIds(),
    resultByCategory: await resultByCategory(categories, migrationStorage),
  }
}

async function newLines(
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

function migrationWork(
  likedOrder: LikedOrder,
  migrationStorage: MigrationStorage,
  simulatedRun: SimulatedRun,
): (job: MigrationJob) => Promise<void> {
  const httpClient = engineHttpClient(simulatedRun)
  const destinationClient = new DestinationClient(httpClient, demoDestination().accessToken)
  const { clock } = simulatedRun.spotify
  const playlistMigration = new PlaylistMigration(destinationClient, migrationStorage)
  const libraryMigration = new LibraryMigration(destinationClient, migrationStorage, clock)
  return async ({ playlists, categories }) => {
    await playlistMigration.run(playlists)
    await libraryMigration.run(categories, likedOrder)
  }
}

export async function runJobs(
  { jobs, likedOrder }: SelectedJobs,
  simulatedRun: SimulatedRun,
): Promise<JobOutcome> {
  const { spotify, jobStorage, print } = simulatedRun
  const migrationStorage = new MemoryMigrationStorage()
  const migrate = migrationWork(likedOrder, migrationStorage, simulatedRun)
  const pausableJob = new PausableJob(jobStorage, spotify.clock)
  for (const job of jobs) {
    const earlierWork = await processedWork(job, migrationStorage)
    const outcome = await pausableJob.run(() => migrate(job))
    const lines = await newLines(job, earlierWork, migrationStorage)
    lines.forEach(print)
    if (outcome.status !== 'finished') {
      return outcome
    }
    if (lines.length === 0) {
      print('Nothing to migrate')
    }
  }
  return { status: 'finished' }
}
