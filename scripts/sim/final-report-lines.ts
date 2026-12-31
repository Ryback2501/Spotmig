import type {
  FinalReport,
  ReportedCategory,
  ReportedEdit,
  ReportedPlaylist,
  ReportNote,
  UnmigratedItem,
} from '../../src/engine/final-report.ts'
import type { Figures } from '../../src/engine/progress-figures.ts'
import { CATEGORY_LABELS } from './snapshot-lines.ts'

const NOTE_TEXTS: Readonly<Record<ReportNote, string>> = {
  'listening-progress-not-transferred': 'listening-progress-not-transferred',
  'remove-app-access': 'remove-app-access (SOURCE and DESTINATION)',
}

function figuresText({ migratedCount, skippedCount, failedCount }: Figures): string {
  return `${migratedCount} migrated, ${skippedCount} skipped, ${failedCount} failed`
}

function itemLine({ position, itemName, reason }: UnmigratedItem): string {
  return `    #${position} ${itemName ?? '(unavailable item)'}: ${reason}`
}

function replacedCopiesText(replacedCopyCount: number): string {
  if (replacedCopyCount === 0) {
    return ''
  }
  return replacedCopyCount === 1
    ? ', the edited one is still there'
    : `, the ${replacedCopyCount} edited ones are still there`
}

function editText(edit: ReportedEdit | null): string {
  if (edit === null) {
    return ''
  }
  const { reason, choice, replacedCopyCount } = edit
  const choiceText = choice === 'skip' ? 'left as it is' : 'fresh copy'
  return `, ${reason} (${choiceText}${replacedCopiesText(replacedCopyCount)})`
}

function playlistLines(playlist: ReportedPlaylist): readonly string[] {
  if (playlist.status === 'skipped') {
    return [`${playlist.name}: skipped (${playlist.reason})`]
  }
  const { name, figures, unmigratedItems, edit } = playlist
  return [`${name}: ${figuresText(figures)}${editText(edit)}`, ...unmigratedItems.map(itemLine)]
}

function categoryLines(category: ReportedCategory): readonly string[] {
  const label = CATEGORY_LABELS[category.name]
  return category.status === 'unavailable'
    ? [`${label}: unavailable`]
    : [`${label}: ${figuresText(category.figures)}`, ...category.unmigratedItems.map(itemLine)]
}

export function finalReportLines(report: FinalReport): readonly string[] {
  const { playlists, categories, notes, canRetry } = report
  return [
    'Final report',
    ...playlists.flatMap(playlistLines),
    ...categories.flatMap(categoryLines),
    ...notes.map((note) => `Note: ${NOTE_TEXTS[note]}`),
    ...(canRetry ? ['The failed items can be retried'] : []),
  ]
}
