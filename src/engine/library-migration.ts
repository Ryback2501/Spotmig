import type { DestinationClient } from '../spotify/destination-client.ts'
import type { CategoryResult, FailedItem } from './category-result.ts'
import { CHECKED_CATEGORY_NAMES, unsavedItems } from './library-check.ts'
import type { LibrarySaving } from './library-saving.ts'
import type { PlannedCategory } from './migration-plan.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { RefusedItem } from './saving-progress.ts'
import { entriesInSavingOrder } from './saving-order.ts'
import { inSourceOrder, type MigratableEntry, migratableEntries } from './snapshot-entries.ts'
import type { CategoryEntry, LibraryItem } from './snapshot-storage.ts'
import type { CategoryName } from './source-snapshot.ts'

export type LikedOrder = 'fast' | 'exact'

type LibraryEntry = MigratableEntry<LibraryItem>

function savedResult(
  entries: readonly CategoryEntry[],
  failedItems: readonly FailedItem[],
): CategoryResult {
  const savedCount = migratableEntries(entries).length - failedItems.length
  return { status: 'saved', savedCount, failedItems }
}

function refusedEntries(
  sentEntries: readonly LibraryEntry[],
  refusedItems: readonly RefusedItem[],
): readonly FailedItem[] {
  const statusByUri = new Map(refusedItems.map(({ uri, status }) => [uri, status]))
  return sentEntries.flatMap((entry) => {
    const status = statusByUri.get(entry.item.uri)
    return status === undefined ? [] : [{ ...entry, reason: 'rejected-by-spotify', status }]
  })
}

export class LibraryMigration {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage
  private readonly librarySaving: LibrarySaving

  constructor(
    destinationClient: DestinationClient,
    migrationStorage: MigrationStorage,
    librarySaving: LibrarySaving,
  ) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
    this.librarySaving = librarySaving
  }

  async run(categories: readonly PlannedCategory[], likedOrder: LikedOrder): Promise<void> {
    for (const category of categories) {
      if ((await this.migrationStorage.categoryResult(category.name)) === null) {
        await this.finish(category.name, await this.migrate(category, likedOrder))
      }
    }
  }

  async retryableCategories(
    categories: readonly PlannedCategory[],
  ): Promise<readonly PlannedCategory[]> {
    const failedItems = await Promise.all(categories.map(({ name }) => this.failedItems(name)))
    return categories.filter((_category, index) => (failedItems[index] ?? []).length > 0)
  }

  async retryFailedItems(
    categories: readonly PlannedCategory[],
    likedOrder: LikedOrder,
  ): Promise<void> {
    for (const { name, entries } of await this.retryableCategories(categories)) {
      const failedItems = await this.failedItems(name)
      const failedPositions = new Set(failedItems.map(({ position }) => position))
      const failedEntries = entries.filter(({ position }) => failedPositions.has(position))
      const stillFailedItems = await this.save(name, failedEntries, likedOrder)
      await this.finish(name, savedResult(entries, stillFailedItems))
    }
  }

  private async finish(name: CategoryName, result: CategoryResult): Promise<void> {
    await this.librarySaving.forgetProgress(name)
    await this.migrationStorage.saveCategoryResult(name, result)
  }

  private async failedItems(name: CategoryName): Promise<readonly FailedItem[]> {
    const result = await this.migrationStorage.categoryResult(name)
    return result?.status === 'saved' ? result.failedItems : []
  }

  private async migrate(
    { name, status, entries }: PlannedCategory,
    likedOrder: LikedOrder,
  ): Promise<CategoryResult> {
    if (status === 'unavailable') {
      return { status }
    }
    return savedResult(entries, await this.save(name, entries, likedOrder))
  }

  private async save(
    name: CategoryName,
    entries: readonly CategoryEntry[],
    likedOrder: LikedOrder,
  ): Promise<readonly FailedItem[]> {
    const sentEntries = migratableEntries(entriesInSavingOrder(entries))
    const uris = sentEntries.map(({ item }) => item.uri)
    const refusedItems =
      name === 'likedSongs' && likedOrder === 'exact'
        ? await this.librarySaving.saveOneByOne(name, uris)
        : await this.librarySaving.saveInBatches(name, uris)
    const refusedUris = new Set(refusedItems.map(({ uri }) => uri))
    const acceptedEntries = sentEntries.filter(({ item }) => !refusedUris.has(item.uri))
    const missingItems = CHECKED_CATEGORY_NAMES.has(name)
      ? await unsavedItems(this.destinationClient, acceptedEntries)
      : []
    return inSourceOrder([...refusedEntries(sentEntries, refusedItems), ...missingItems])
  }
}
