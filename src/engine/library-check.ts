import type { DestinationClient } from '../spotify/destination-client.ts'
import { batchesOf } from './batches.ts'
import type { FailedItem } from './category-result.ts'
import { containsRequest, SAVED_ITEMS_LIMIT } from './destination-requests.ts'
import type { MigratableEntry } from './snapshot-entries.ts'
import type { LibraryItem } from './snapshot-storage.ts'
import type { CategoryName } from './source-snapshot.ts'

export const CHECKED_CATEGORY_NAMES: ReadonlySet<CategoryName> = new Set([
  'podcasts',
  'episodes',
  'audiobooks',
])

function savedAnswers(body: unknown, itemCount: number): readonly boolean[] {
  const answers: readonly unknown[] = Array.isArray(body) ? body : []
  const booleans = answers.filter((answer) => typeof answer === 'boolean')
  if (answers.length !== itemCount || booleans.length !== itemCount) {
    throw new Error(`the library check of ${itemCount} items did not get one yes or no for each`)
  }
  return booleans
}

export async function unsavedItems(
  destinationClient: DestinationClient,
  sentEntries: readonly MigratableEntry<LibraryItem>[],
): Promise<readonly FailedItem[]> {
  const failedItems: FailedItem[] = []
  for (const batch of batchesOf(sentEntries, SAVED_ITEMS_LIMIT)) {
    const uris = batch.map(({ item }) => item.uri)
    const body = await destinationClient.send(containsRequest(uris))
    const answers = savedAnswers(body, batch.length)
    const unsavedEntries = batch.filter((_entry, index) => answers[index] === false)
    failedItems.push(
      ...unsavedEntries.map(
        (entry) => ({ ...entry, reason: 'not-available-in-destination-country' }) as const,
      ),
    )
  }
  return failedItems
}
