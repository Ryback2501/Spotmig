export interface Figures {
  readonly migratedCount: number
  readonly skippedCount: number
  readonly failedCount: number
  readonly totalCount: number
}

export function processedCount({ migratedCount, skippedCount, failedCount }: Figures): number {
  return migratedCount + skippedCount + failedCount
}

export function percentageOf(partCount: number, totalCount: number): number {
  return totalCount === 0 ? 100 : Math.floor((partCount / totalCount) * 100)
}

export function percentage(figures: Figures): number {
  return percentageOf(processedCount(figures), figures.totalCount)
}

export function totalFigures(stepFigures: readonly Figures[]): Figures {
  return stepFigures.reduce(
    (sum, figures) => ({
      migratedCount: sum.migratedCount + figures.migratedCount,
      skippedCount: sum.skippedCount + figures.skippedCount,
      failedCount: sum.failedCount + figures.failedCount,
      totalCount: sum.totalCount + figures.totalCount,
    }),
    { migratedCount: 0, skippedCount: 0, failedCount: 0, totalCount: 0 },
  )
}
