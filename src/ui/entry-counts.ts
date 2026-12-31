import { migratableCount, type SnapshotEntry } from '../engine/snapshot-entries.ts'
import type { PageLanguage } from '../i18n/page-language.ts'

export function entryCounts(
  entries: readonly SnapshotEntry[],
  pageLanguage: PageLanguage,
): readonly string[] {
  const migratableEntryCount = migratableCount(entries)
  return [
    pageLanguage.countText('count.items', entries.length),
    pageLanguage.countText('count.migratable', migratableEntryCount),
    pageLanguage.countText('count.skipped', entries.length - migratableEntryCount),
  ]
}
