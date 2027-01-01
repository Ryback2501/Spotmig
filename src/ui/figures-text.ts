import type { Figures } from '../engine/progress-figures.ts'
import type { PageLanguage } from '../i18n/page-language.ts'

export function figuresText(
  { migratedCount, skippedCount, failedCount, totalCount }: Figures,
  pageLanguage: PageLanguage,
): string {
  return pageLanguage.text('migration.figures', {
    migrated: pageLanguage.countText('count.migrated', migratedCount),
    skipped: pageLanguage.countText('count.skipped', skippedCount),
    failed: pageLanguage.countText('count.failed', failedCount),
    total: pageLanguage.numberText(totalCount),
  })
}
