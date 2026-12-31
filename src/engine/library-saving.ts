import type { Clock } from '../spotify/clock.ts'
import { batchesOf } from './batches.ts'
import { SAVED_ITEMS_LIMIT, saveRequest } from './destination-requests.ts'
import type { DestinationWrites } from './destination-writes.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { CategoryName } from './source-snapshot.ts'

const EXACT_ORDER_GAP_MILLISECONDS = 1100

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

  async saveInBatches(category: CategoryName, uris: readonly string[]): Promise<void> {
    let savedCount = await this.migrationStorage.savedItemCount(category)
    for (const batch of batchesOf(uris.slice(savedCount), SAVED_ITEMS_LIMIT)) {
      savedCount += batch.length
      await this.save(category, batch, savedCount)
    }
  }

  async saveOneByOne(category: CategoryName, uris: readonly string[]): Promise<void> {
    const savedCount = await this.migrationStorage.savedItemCount(category)
    for (const [index, uri] of uris.slice(savedCount).entries()) {
      const earlierCount = savedCount + index
      if (earlierCount > 0) {
        await this.clock.sleep(EXACT_ORDER_GAP_MILLISECONDS)
      }
      await this.save(category, [uri], earlierCount + 1)
    }
  }

  private async save(
    category: CategoryName,
    uris: readonly string[],
    savedCountAfter: number,
  ): Promise<void> {
    await this.destinationWrites.send(saveRequest(uris), {
      confirmedResult: () => 'saved',
      findResult: () => Promise.resolve(null),
    })
    await this.migrationStorage.saveSavedItemCount(category, savedCountAfter)
  }
}
