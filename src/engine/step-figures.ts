import type { JobStep } from './job-step.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { storedProgress } from './playlist-copy.ts'
import { differingEntriesIn } from './playlist-verification.ts'
import type { Figures } from './progress-figures.ts'
import { NOTHING_SAVED } from './saving-progress.ts'
import type { CategoryName } from './source-snapshot.ts'

type StepCounts = Pick<Figures, 'migratedCount' | 'failedCount'> & {
  readonly isProcessed: boolean
}

async function playlistCounts(
  sourcePlaylistId: string,
  migratableCount: number,
  migrationStorage: MigrationStorage,
): Promise<StepCounts> {
  const verification = await migrationStorage.playlistVerification(sourcePlaylistId)
  if (verification?.status === 'left-edited') {
    const failedCount = verification.failedEntries.length
    return { migratedCount: migratableCount - failedCount, failedCount, isProcessed: true }
  }
  const { confirmedCount, refusedEntries } = await storedProgress(
    migrationStorage,
    sourcePlaylistId,
  )
  const differingCount = differingEntriesIn(verification).length
  const processedIds = await migrationStorage.processedPlaylistIds()
  return {
    migratedCount: confirmedCount - differingCount,
    failedCount: refusedEntries.length + differingCount,
    isProcessed:
      processedIds.includes(sourcePlaylistId) && verification?.status !== 'edited-in-destination',
  }
}

async function skippedPlaylistCounts(
  sourcePlaylistId: string,
  migrationStorage: MigrationStorage,
): Promise<StepCounts> {
  const processedIds = await migrationStorage.processedPlaylistIds()
  return {
    migratedCount: 0,
    failedCount: 0,
    isProcessed: processedIds.includes(sourcePlaylistId),
  }
}

async function categoryCounts(
  category: CategoryName,
  migrationStorage: MigrationStorage,
): Promise<StepCounts> {
  const result = await migrationStorage.categoryResult(category)
  const { processedCount, refusedItems } =
    (await migrationStorage.savingProgress(category)) ?? NOTHING_SAVED
  const acceptedCount = processedCount - refusedItems.length
  return result?.status === 'saved'
    ? {
        migratedCount: result.savedCount + acceptedCount,
        failedCount: result.failedItems.length - acceptedCount,
        isProcessed: true,
      }
    : {
        migratedCount: acceptedCount,
        failedCount: refusedItems.length,
        isProcessed: result !== null,
      }
}

function stepCounts(
  { container, migratableCount }: JobStep,
  migrationStorage: MigrationStorage,
): Promise<StepCounts> {
  switch (container.kind) {
    case 'playlist':
      return playlistCounts(container.id, migratableCount, migrationStorage)
    case 'skipped-playlist':
      return skippedPlaylistCounts(container.id, migrationStorage)
    case 'category':
      return categoryCounts(container.name, migrationStorage)
  }
}

export async function isStepProcessed(
  step: JobStep,
  migrationStorage: MigrationStorage,
): Promise<boolean> {
  const { isProcessed } = await stepCounts(step, migrationStorage)
  return isProcessed
}

export async function storedFigures(
  step: JobStep,
  migrationStorage: MigrationStorage,
): Promise<Figures> {
  const { totalCount } = step.figures
  const { migratedCount, failedCount, isProcessed } = await stepCounts(step, migrationStorage)
  const skippedCount = isProcessed ? totalCount - step.migratableCount : 0
  return { migratedCount, skippedCount, failedCount, totalCount }
}
