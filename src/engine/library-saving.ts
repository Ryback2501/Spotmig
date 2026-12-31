import type { Clock } from '../spotify/clock.ts'
import { SAVED_ITEMS_LIMIT, saveRequest } from './destination-requests.ts'
import type { DestinationWrites } from './destination-writes.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { isRefusedBatch } from './refused-batch.ts'
import {
  NOTHING_SAVED,
  progressAfterRefusal,
  progressAfterSave,
  type RefusedItem,
  type SavingProgress,
} from './saving-progress.ts'
import type { CategoryName } from './source-snapshot.ts'

interface SavingPace {
  readonly batchSize: number
  readonly gapMilliseconds: number
}

const FAST_PACE: SavingPace = { batchSize: SAVED_ITEMS_LIMIT, gapMilliseconds: 0 }
const EXACT_ORDER_PACE: SavingPace = { batchSize: 1, gapMilliseconds: 1100 }

export class LibrarySaving {
  private readonly destinationWrites: DestinationWrites
  private readonly migrationStorage: MigrationStorage
  private readonly clock: Clock

  constructor(
    destinationWrites: DestinationWrites,
    migrationStorage: MigrationStorage,
    clock: Clock,
  ) {
    this.destinationWrites = destinationWrites
    this.migrationStorage = migrationStorage
    this.clock = clock
  }

  saveInBatches(category: CategoryName, uris: readonly string[]): Promise<readonly RefusedItem[]> {
    return this.save(category, uris, FAST_PACE)
  }

  saveOneByOne(category: CategoryName, uris: readonly string[]): Promise<readonly RefusedItem[]> {
    return this.save(category, uris, EXACT_ORDER_PACE)
  }

  startAgain(category: CategoryName): Promise<void> {
    return this.migrationStorage.saveSavingProgress(category, NOTHING_SAVED)
  }

  private async save(
    category: CategoryName,
    uris: readonly string[],
    { batchSize, gapMilliseconds }: SavingPace,
  ): Promise<readonly RefusedItem[]> {
    let progress = (await this.migrationStorage.savingProgress(category)) ?? NOTHING_SAVED
    while (progress.processedCount < uris.length) {
      const { processedCount, splitSizes } = progress
      if (processedCount > 0 && gapMilliseconds > 0) {
        await this.clock.sleep(gapMilliseconds)
      }
      const batchEnd = processedCount + (splitSizes[0] ?? batchSize)
      progress = await this.progressAfterSending(progress, uris.slice(processedCount, batchEnd))
      await this.migrationStorage.saveSavingProgress(category, progress)
    }
    return progress.refusedItems
  }

  private async progressAfterSending(
    progress: SavingProgress,
    batch: readonly string[],
  ): Promise<SavingProgress> {
    try {
      await this.destinationWrites.send(saveRequest(batch), {
        confirmedResult: () => 'saved',
        findResult: () => Promise.resolve(null),
      })
      return progressAfterSave(progress, batch)
    } catch (error) {
      if (isRefusedBatch(error)) {
        return progressAfterRefusal(progress, batch, error.status)
      }
      throw error
    }
  }
}
