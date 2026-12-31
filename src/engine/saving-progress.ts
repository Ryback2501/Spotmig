import { halfSizes } from './batches.ts'

export interface RefusedItem {
  readonly uri: string
  readonly status: number
}

export interface SavingProgress {
  readonly processedCount: number
  readonly splitSizes: readonly number[]
  readonly refusedItems: readonly RefusedItem[]
}

export const NOTHING_SAVED: SavingProgress = { processedCount: 0, splitSizes: [], refusedItems: [] }

export function progressAfterSave(
  { processedCount, splitSizes, refusedItems }: SavingProgress,
  batch: readonly string[],
): SavingProgress {
  return {
    processedCount: processedCount + batch.length,
    splitSizes: splitSizes.slice(1),
    refusedItems,
  }
}

export function progressAfterRefusal(
  progress: SavingProgress,
  batch: readonly string[],
  status: number,
): SavingProgress {
  const { splitSizes, refusedItems } = progress
  if (batch.length > 1) {
    return { ...progress, splitSizes: [...halfSizes(batch.length), ...splitSizes.slice(1)] }
  }
  return {
    ...progressAfterSave(progress, batch),
    refusedItems: [...refusedItems, ...batch.map((uri) => ({ uri, status }))],
  }
}
