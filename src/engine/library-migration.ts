import type { Clock } from '../spotify/clock.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import { batchesOf } from './batches.ts'
import type { CategoryResult, FailedItem } from './category-result.ts'
import { containsRequest, SAVED_ITEMS_LIMIT, saveRequest } from './destination-requests.ts'
import { CHECKED_CATEGORY_NAMES, savedAnswers } from './library-check.ts'
import type { PlannedCategory } from './migration-plan.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { entriesInSavingOrder } from './saving-order.ts'
import { type MigratableEntry, migratableEntries } from './snapshot-entries.ts'
import type { LibraryItem } from './snapshot-storage.ts'

const EXACT_ORDER_GAP_MILLISECONDS = 1100

export type LikedOrder = 'fast' | 'exact'

export class LibraryMigration {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage
  private readonly clock: Clock

  constructor(
    destinationClient: DestinationClient,
    migrationStorage: MigrationStorage,
    clock: Clock,
  ) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
    this.clock = clock
  }

  async run(categories: readonly PlannedCategory[], likedOrder: LikedOrder): Promise<void> {
    for (const category of categories) {
      if ((await this.migrationStorage.categoryResult(category.name)) === null) {
        const result = await this.migrate(category, likedOrder)
        await this.migrationStorage.saveCategoryResult(category.name, result)
      }
    }
  }

  private async migrate(
    { name, status, entries }: PlannedCategory,
    likedOrder: LikedOrder,
  ): Promise<CategoryResult> {
    if (status === 'unavailable') {
      return { status }
    }
    const sentEntries = migratableEntries(entriesInSavingOrder(entries))
    const uris = sentEntries.map(({ item }) => item.uri)
    if (name === 'likedSongs' && likedOrder === 'exact') {
      await this.saveOneByOne(uris)
    } else {
      await this.saveInBatches(uris)
    }
    const failedItems = CHECKED_CATEGORY_NAMES.has(name) ? await this.unsavedItems(sentEntries) : []
    return { status: 'saved', savedCount: uris.length - failedItems.length, failedItems }
  }

  private async saveInBatches(uris: readonly string[]): Promise<void> {
    for (const batch of batchesOf(uris, SAVED_ITEMS_LIMIT)) {
      await this.destinationClient.send(saveRequest(batch))
    }
  }

  private async saveOneByOne(uris: readonly string[]): Promise<void> {
    for (const [index, uri] of uris.entries()) {
      if (index > 0) {
        await this.clock.sleep(EXACT_ORDER_GAP_MILLISECONDS)
      }
      await this.destinationClient.send(saveRequest([uri]))
    }
  }

  private async unsavedItems(
    sentEntries: readonly MigratableEntry<LibraryItem>[],
  ): Promise<readonly FailedItem[]> {
    const failedItems: FailedItem[] = []
    for (const batch of batchesOf(sentEntries, SAVED_ITEMS_LIMIT)) {
      const uris = batch.map(({ item }) => item.uri)
      const body = await this.destinationClient.send(containsRequest(uris))
      const answers = savedAnswers(body, batch.length)
      const unsavedEntries = batch.filter((_entry, index) => answers[index] === false)
      failedItems.push(
        ...unsavedEntries.map(
          (entry) => ({ ...entry, reason: 'not-available-in-destination-country' }) as const,
        ),
      )
    }
    return failedItems.toSorted((one, other) => one.position - other.position)
  }
}
