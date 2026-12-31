import type { LibraryItem } from './snapshot-storage.ts'

export interface FailedItem {
  readonly position: number
  readonly reason: 'not-available-in-destination-country'
  readonly item: LibraryItem
}

export type CategoryResult =
  | { readonly status: 'unavailable' }
  | {
      readonly status: 'saved'
      readonly savedCount: number
      readonly failedItems: readonly FailedItem[]
    }
