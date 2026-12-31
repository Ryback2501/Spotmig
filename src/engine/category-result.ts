import type { LibraryItem } from './snapshot-storage.ts'

interface FailedEntry {
  readonly position: number
  readonly item: LibraryItem
}

export type FailedItem =
  | (FailedEntry & { readonly reason: 'not-available-in-destination-country' })
  | (FailedEntry & { readonly reason: 'rejected-by-spotify'; readonly status: number })

export type CategoryResult =
  | { readonly status: 'unavailable' }
  | {
      readonly status: 'saved'
      readonly savedCount: number
      readonly failedItems: readonly FailedItem[]
    }

export function failedItemsIn(result: CategoryResult | null): readonly FailedItem[] {
  return result?.status === 'saved' ? result.failedItems : []
}
