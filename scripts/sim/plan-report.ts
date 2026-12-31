import type { MigrationPlan, SkippedEntry } from '../../src/engine/migration-plan.ts'
import { CATEGORY_LABELS, categoryLine, playlistLine } from './snapshot-lines.ts'

function totalLine({ itemCount, playlistEntryCount, skippedEntries }: MigrationPlan): string {
  const skippedCount = skippedEntries.length
  const migratableCount = itemCount - skippedCount
  return `Total: ${itemCount} items (${playlistEntryCount} playlist entries), ${migratableCount} migratable, ${skippedCount} skipped`
}

function skippedEntryLine({ container, position, itemName, reason }: SkippedEntry): string {
  const containerName =
    container.kind === 'playlist' ? container.name : CATEGORY_LABELS[container.name]
  return `${containerName} #${position} ${itemName ?? '(unavailable item)'}: ${reason}`
}

function outlookLines({ requestEstimate, suggestedPlaylist }: MigrationPlan): readonly string[] {
  const { fast, exactOrder } = requestEstimate
  if (fast === 0) {
    return ['Nothing to migrate']
  }
  const estimateLine = `Estimated requests: Fast ${fast} · Exact order ${exactOrder}`
  if (suggestedPlaylist === null) {
    return [estimateLine]
  }
  const { playlist, entries } = suggestedPlaylist
  return [estimateLine, `Try first: ${playlist.name} (${entries.length} entries)`]
}

export function planLines(plan: MigrationPlan): readonly string[] {
  return [
    ...plan.playlists.map((playlist) => `- ${playlistLine(playlist)}`),
    ...plan.categories.map((category) => `- ${categoryLine(category.name, category)}`),
    totalLine(plan),
    ...plan.skippedEntries.map(skippedEntryLine),
    ...outlookLines(plan),
  ]
}
