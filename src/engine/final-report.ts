import type { RefusedEntry } from './addition-progress.ts'
import { type FailedItem, failedItemsIn } from './category-result.ts'
import type { EditChoice } from './edited-playlists.ts'
import type { MigrationJob } from './migration.ts'
import type { PlannedCategory } from './migration-plan.ts'
import type { MigrationStorage } from './migration-storage.ts'
import {
  type DifferingEntry,
  hasRetryableEntry,
  type PlaylistVerification,
  type UncopiedEntry,
} from './playlist-verification.ts'
import { type Figures, totalFigures } from './progress-figures.ts'
import { inSourceOrder, migratableCount, type SnapshotEntry } from './snapshot-entries.ts'
import type { PlaylistToCopy, SnapshotPlaylist } from './snapshot-playlists.ts'
import type { EntrySkipReason, PlaylistSkipReason } from './snapshot-storage.ts'
import type { CategoryName } from './source-snapshot.ts'
import { storedStep } from './step-figures.ts'

type FailedEntry = RefusedEntry | DifferingEntry | UncopiedEntry | FailedItem

export interface UnmigratedItem {
  readonly position: number
  readonly itemName: string | null
  readonly reason: EntrySkipReason | FailedEntry['reason']
}

export interface ReportedEdit {
  readonly reason: 'edited-in-destination'
  readonly choice: EditChoice
  readonly replacedCopyCount: number
}

export interface ReportedVerification {
  readonly matchCount: number
  readonly regionalCount: number
}

interface ReportedEntries {
  readonly status: 'processed'
  readonly figures: Figures
  readonly unmigratedItems: readonly UnmigratedItem[]
}

export type ReportedPlaylist =
  | (ReportedEntries & {
      readonly name: string
      readonly edit: ReportedEdit | null
      readonly verification: ReportedVerification | null
    })
  | { readonly status: 'skipped'; readonly name: string; readonly reason: PlaylistSkipReason }

export type ReportedCategory =
  | (ReportedEntries & { readonly name: CategoryName })
  | { readonly status: 'unavailable'; readonly name: CategoryName }

const REPORT_NOTES = ['listening-progress-not-transferred', 'remove-app-access'] as const

export type ReportNote = (typeof REPORT_NOTES)[number]

export interface FinalReport {
  readonly figures: Figures
  readonly playlists: readonly ReportedPlaylist[]
  readonly categories: readonly ReportedCategory[]
  readonly notes: readonly ReportNote[]
  readonly canRetry: boolean
}

function reportedSkips({ position, item, skipReason }: SnapshotEntry): readonly UnmigratedItem[] {
  return skipReason === null ? [] : [{ position, itemName: item?.name ?? null, reason: skipReason }]
}

function reportedFailure(entry: FailedEntry): UnmigratedItem {
  const { position, reason } = entry
  const { name } = reason === 'differs-in-destination' ? entry.expectedItem : entry.item
  return { position, itemName: name, reason }
}

function reportedEntries(
  entries: readonly SnapshotEntry[],
  failedEntries: readonly FailedEntry[],
): ReportedEntries {
  const sentCount = migratableCount(entries)
  const failedCount = failedEntries.length
  return {
    status: 'processed',
    figures: {
      migratedCount: sentCount - failedCount,
      skippedCount: entries.length - sentCount,
      failedCount,
      totalCount: entries.length,
    },
    unmigratedItems: inSourceOrder([
      ...entries.flatMap(reportedSkips),
      ...failedEntries.map(reportedFailure),
    ]),
  }
}

function reportedEdit(
  verification: PlaylistVerification | null,
  replacedCopyCount: number,
): ReportedEdit | null {
  const isLeftEdited = verification?.status === 'left-edited'
  return isLeftEdited || replacedCopyCount > 0
    ? {
        reason: 'edited-in-destination',
        choice: isLeftEdited ? 'skip' : 'fresh-copy',
        replacedCopyCount,
      }
    : null
}

function reportedVerification(
  verification: PlaylistVerification | null,
): ReportedVerification | null {
  if (verification?.status !== 'compared') {
    return null
  }
  const { matchCount, regionalCount } = verification
  return { matchCount, regionalCount }
}

async function copiedPlaylist(
  { playlist, entries }: PlaylistToCopy,
  migrationStorage: MigrationStorage,
): Promise<ReportedPlaylist> {
  const verification = await migrationStorage.playlistVerification(playlist.id)
  const replacedCopyCount = await migrationStorage.replacedCopyCount(playlist.id)
  const failedEntries =
    verification === null || verification.status === 'edited-in-destination'
      ? []
      : verification.failedEntries
  return {
    name: playlist.name,
    ...reportedEntries(entries, failedEntries),
    edit: reportedEdit(verification, replacedCopyCount),
    verification: reportedVerification(verification),
  }
}

async function reportedPlaylist(
  snapshotPlaylist: SnapshotPlaylist,
  migrationStorage: MigrationStorage,
): Promise<readonly ReportedPlaylist[]> {
  switch (snapshotPlaylist.kind) {
    case 'to-copy':
      return [await copiedPlaylist(snapshotPlaylist, migrationStorage)]
    case 'to-follow':
      return []
    case 'skipped': {
      const { playlist, reason } = snapshotPlaylist
      return [{ status: 'skipped', name: playlist.name, reason }]
    }
  }
}

async function reportedCategory(
  { name, entries }: PlannedCategory,
  migrationStorage: MigrationStorage,
): Promise<ReportedCategory> {
  const result = await migrationStorage.categoryResult(name)
  return result?.status === 'saved'
    ? { name, ...reportedEntries(entries, result.failedItems) }
    : { status: 'unavailable', name }
}

async function endedJob(
  { playlists, categories }: MigrationJob,
  migrationStorage: MigrationStorage,
): Promise<MigrationJob> {
  const storedSteps = await migrationStorage.jobSteps()
  const steps = await Promise.all(storedSteps.map((step) => storedStep(step, migrationStorage)))
  const unprocessedStep = steps.find(({ isProcessed }) => !isProcessed)
  if (unprocessedStep !== undefined) {
    throw new Error(`the job has not ended: "${unprocessedStep.container.name}" is not processed`)
  }
  const playlistIds = steps.flatMap(({ container }) =>
    container.kind === 'category' ? [] : [container.id],
  )
  const categoryNames = steps.flatMap(({ container }) =>
    container.kind === 'category' ? [container.name] : [],
  )
  return {
    playlists: playlists.filter(({ playlist }) => playlistIds.includes(playlist.id)),
    categories: categories.filter(({ name }) => categoryNames.includes(name)),
  }
}

async function canRetry(
  { playlists, categories }: MigrationJob,
  migrationStorage: MigrationStorage,
): Promise<boolean> {
  const verifications = await Promise.all(
    playlists.map(({ playlist }) => migrationStorage.playlistVerification(playlist.id)),
  )
  const results = await Promise.all(
    categories.map(({ name }) => migrationStorage.categoryResult(name)),
  )
  return (
    verifications.some(hasRetryableEntry) ||
    results.some((result) => failedItemsIn(result).length > 0)
  )
}

function figuresIn(parts: readonly (ReportedPlaylist | ReportedCategory)[]): Figures {
  return totalFigures(parts.flatMap((part) => (part.status === 'processed' ? [part.figures] : [])))
}

export async function finalReport(
  job: MigrationJob,
  migrationStorage: MigrationStorage,
): Promise<FinalReport> {
  const { playlists, categories } = await endedJob(job, migrationStorage)
  const playlistReports = await Promise.all(
    playlists.map((playlist) => reportedPlaylist(playlist, migrationStorage)),
  )
  const reportedPlaylists = playlistReports.flat()
  const reportedCategories = await Promise.all(
    categories.map((category) => reportedCategory(category, migrationStorage)),
  )
  return {
    figures: figuresIn([...reportedPlaylists, ...reportedCategories]),
    playlists: reportedPlaylists,
    categories: reportedCategories,
    notes: REPORT_NOTES,
    canRetry: await canRetry(job, migrationStorage),
  }
}
