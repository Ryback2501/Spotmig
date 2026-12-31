import { describe, expect, it } from 'vitest'

import { NOTHING_ADDED, type RefusedEntry } from '../src/engine/addition-progress.ts'
import { EditedPlaylists } from '../src/engine/edited-playlists.ts'
import type { JobState } from '../src/engine/job-state.ts'
import { MigrationProgress } from '../src/engine/migration-progress.ts'
import type { MigrationJob } from '../src/engine/migration.ts'
import { ObservedMigrationStorage } from '../src/engine/observed-migration-storage.ts'
import type { ProgressUpdate } from '../src/engine/progress-update.ts'
import { NOTHING_SAVED } from '../src/engine/saving-progress.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import {
  categoryOf,
  migratableEntries,
  playlistToCopy,
  unavailableEntry,
} from './small-snapshot.ts'

const ROCK = playlistToCopy('Rock', [
  ...migratableEntries(8),
  unavailableEntry(8),
  unavailableEntry(9),
])
const JOB: MigrationJob = {
  playlists: [ROCK],
  categories: [{ name: 'podcasts', ...categoryOf(10) }],
}
const RUNNING: JobState = { state: 'running' }
const COMPARED = { status: 'compared', matchCount: 8, regionalCount: 0, failedEntries: [] } as const

function songAt(position: number) {
  const uri = `spotify:track:${position}`
  return { uri, type: 'track', name: `Song ${position}`, artists: [], coverUrl: null } as const
}

function refusedAt(position: number): RefusedEntry {
  return { position, reason: 'rejected-by-spotify', status: 400, item: songAt(position) }
}

function missingItem(position: number) {
  const reason = 'not-available-in-destination-country'
  return { position, reason, item: songAt(position) } as const
}

async function startedProgress(job: MigrationJob = JOB) {
  const updates: ProgressUpdate[] = []
  const migrationStorage = new MemoryMigrationStorage()
  const progress = new MigrationProgress(migrationStorage, (update) => updates.push(update))
  await progress.start(job)
  return {
    progress,
    migrationStorage,
    observedStorage: new ObservedMigrationStorage(migrationStorage, progress),
    updates,
  }
}

function counts({
  migratedCount,
  skippedCount,
  failedCount,
  totalCount,
}: {
  readonly migratedCount: number
  readonly skippedCount: number
  readonly failedCount: number
  readonly totalCount: number
}): readonly number[] {
  return [migratedCount, skippedCount, failedCount, totalCount]
}

function shownFigures(updates: readonly ProgressUpdate[]) {
  return updates.map((update) =>
    update.phase === 'migration'
      ? {
          job: counts(update.jobFigures),
          step: update.step === null ? null : counts(update.step.figures),
        }
      : null,
  )
}

function processedFlags(updates: readonly ProgressUpdate[]) {
  return updates.map((update) =>
    update.phase === 'migration' ? update.steps.map(({ isProcessed }) => isProcessed) : null,
  )
}

describe('MigrationProgress for a playlist', () => {
  it('counts confirmed entries, and the skipped ones once the playlist is processed', async () => {
    const { observedStorage, updates } = await startedProgress()

    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, pendingUris: ['a'] })
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 5 })
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 8 })
    await observedStorage.savePlaylistVerification('Rock', COMPARED)
    await observedStorage.markPlaylistProcessed('Rock')

    expect(shownFigures(updates)).toEqual([
      { job: [5, 0, 0, 20], step: [5, 0, 0, 10] },
      { job: [8, 0, 0, 20], step: [8, 0, 0, 10] },
      { job: [8, 2, 0, 20], step: [8, 2, 0, 10] },
    ])
    expect(updates.at(-1)).toMatchObject({
      phase: 'migration',
      state: RUNNING,
      step: { container: { kind: 'playlist', id: 'Rock', name: 'Rock' } },
    })
  })

  it('says that the playlist is processed, even when no figure changes', async () => {
    const { observedStorage, updates } = await startedProgress({
      playlists: [playlistToCopy('Jazz', migratableEntries(3))],
      categories: JOB.categories,
    })

    await observedStorage.saveAdditionProgress('Jazz', { ...NOTHING_ADDED, confirmedCount: 3 })
    await observedStorage.markPlaylistProcessed('Jazz')

    expect(processedFlags(updates)).toEqual([
      [false, false],
      [true, false],
    ])
  })

  it('counts a refused entry as failed, and moves one that differs from migrated to failed', async () => {
    const { observedStorage, updates } = await startedProgress()
    const progress = { ...NOTHING_ADDED, confirmedCount: 7, refusedEntries: [refusedAt(0)] }
    const differingEntry = {
      position: 3,
      reason: 'differs-in-destination',
      expectedItem: songAt(3),
      foundItem: null,
    } as const

    await observedStorage.saveAdditionProgress('Rock', progress)
    await observedStorage.savePlaylistVerification('Rock', {
      ...COMPARED,
      failedEntries: [refusedAt(0), differingEntry],
    })

    expect(shownFigures(updates)).toEqual([
      { job: [7, 0, 1, 20], step: [7, 0, 1, 10] },
      { job: [6, 0, 2, 20], step: [6, 0, 2, 10] },
    ])
  })

  it('moves a refused entry to migrated when the retry inserts it', async () => {
    const { observedStorage, updates } = await startedProgress()
    const refusedEntries = [refusedAt(0)]
    await observedStorage.saveAdditionProgress('Rock', {
      ...NOTHING_ADDED,
      confirmedCount: 7,
      refusedEntries,
    })
    await observedStorage.savePlaylistVerification('Rock', {
      ...COMPARED,
      failedEntries: refusedEntries,
    })
    await observedStorage.markPlaylistProcessed('Rock')

    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 8 })

    expect(shownFigures(updates).slice(-2)).toEqual([
      { job: [7, 2, 1, 20], step: [7, 2, 1, 10] },
      { job: [8, 2, 0, 20], step: [8, 2, 0, 10] },
    ])
  })
})

describe('MigrationProgress for an edited playlist', () => {
  async function editedPlaylist() {
    const parts = await startedProgress({ ...JOB, categories: [] })
    const { observedStorage, progress } = parts
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 5 })
    await observedStorage.savePlaylistVerification('Rock', {
      status: 'edited-in-destination',
      expectedCount: 5,
      foundCount: 6,
    })
    await observedStorage.markPlaylistProcessed('Rock')
    await progress.report({ state: 'waiting-for-choice', playlistName: 'Rock' })
    return { ...parts, editedPlaylists: new EditedPlaylists(parts.migrationStorage) }
  }

  it('leaves its other entries unprocessed while the choice is pending', async () => {
    const { updates } = await editedPlaylist()

    expect(processedFlags(updates)).toEqual([[false], [false]])
    expect(shownFigures(updates)).toEqual([
      { job: [5, 0, 0, 10], step: [5, 0, 0, 10] },
      { job: [5, 0, 0, 10], step: null },
    ])
  })

  it('is still part of a job that starts while the choice is pending', async () => {
    const { progress, updates } = await editedPlaylist()

    await progress.start({ ...JOB, categories: [] })
    await progress.report(RUNNING)

    expect(shownFigures(updates).at(-1)).toEqual({ job: [5, 0, 0, 10], step: null })
  })

  it('counts the rest as failed after Skip', async () => {
    const { editedPlaylists, progress, updates } = await editedPlaylist()

    await editedPlaylists.skip(ROCK)
    await progress.report(RUNNING)

    expect(shownFigures(updates).at(-1)).toEqual({ job: [5, 2, 3, 10], step: null })
  })

  it('rises again after Fresh copy only once the new copy passes the entries counted', async () => {
    const { editedPlaylists, observedStorage, progress, updates } = await editedPlaylist()

    await editedPlaylists.copyAgain(ROCK)
    await progress.report(RUNNING)
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 4 })
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 7 })

    expect(shownFigures(updates).slice(2)).toEqual([
      { job: [5, 0, 0, 10], step: null },
      { job: [7, 0, 0, 10], step: [7, 0, 0, 10] },
    ])
  })
})

describe('MigrationProgress for a category', () => {
  it('counts saved and refused items, and moves the ones the check misses to failed', async () => {
    const { observedStorage, updates } = await startedProgress()
    const refusedItems = [{ uri: 'spotify:track:0', status: 400 }]

    await observedStorage.saveSavingProgress('podcasts', { ...NOTHING_SAVED, processedCount: 4 })
    await observedStorage.saveSavingProgress('podcasts', {
      ...NOTHING_SAVED,
      processedCount: 10,
      refusedItems,
    })
    await observedStorage.saveSavingProgress('podcasts', NOTHING_SAVED)
    await observedStorage.saveCategoryResult('podcasts', {
      status: 'saved',
      savedCount: 7,
      failedItems: [{ ...missingItem(0) }, missingItem(1), missingItem(2)],
    })

    expect(shownFigures(updates)).toEqual([
      { job: [4, 0, 0, 20], step: [4, 0, 0, 10] },
      { job: [9, 0, 1, 20], step: [9, 0, 1, 10] },
      { job: [7, 0, 3, 20], step: [7, 0, 3, 10] },
    ])
  })

  it('counts what the retry saves, without a step back when the category is finished', async () => {
    const { observedStorage, updates } = await startedProgress()
    const failedItems = [missingItem(0), missingItem(1)]
    const result = { status: 'saved', savedCount: 8, failedItems } as const
    await observedStorage.saveCategoryResult('podcasts', result)

    await observedStorage.saveSavingProgress('podcasts', { ...NOTHING_SAVED, processedCount: 2 })
    await observedStorage.saveSavingProgress('podcasts', NOTHING_SAVED)
    await observedStorage.saveCategoryResult('podcasts', {
      status: 'saved',
      savedCount: 10,
      failedItems: [],
    })

    expect(shownFigures(updates).map((shown) => shown?.step)).toEqual([
      [8, 0, 2, 10],
      [10, 0, 0, 10],
    ])
  })

  it('shows a category with nothing in it once it is processed', async () => {
    const category = { name: 'audiobooks', status: 'unavailable', entries: [] } as const
    const { observedStorage, updates } = await startedProgress({
      playlists: [],
      categories: [category],
    })

    await observedStorage.saveCategoryResult('audiobooks', { status: 'unavailable' })

    expect(shownFigures(updates)).toEqual([{ job: [0, 0, 0, 0], step: [0, 0, 0, 0] }])
  })
})

describe('MigrationProgress of a job', () => {
  it('gives every state with the stored figures', async () => {
    const { migrationStorage, observedStorage } = await startedProgress()
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 5 })
    const laterUpdates: ProgressUpdate[] = []
    const laterProgress = new MigrationProgress(migrationStorage, (update) =>
      laterUpdates.push(update),
    )
    const wait: JobState = { state: 'waiting-rate-limit', until: 32_500 }

    await laterProgress.report(RUNNING)
    await laterProgress.report(wait)

    expect(laterUpdates.map(({ state }) => state)).toEqual([RUNNING, wait])
    expect(shownFigures(laterUpdates)).toEqual([
      { job: [5, 0, 0, 20], step: null },
      { job: [5, 0, 0, 20], step: null },
    ])
  })

  it('counts a write whose update was lost when the app closed', async () => {
    const { migrationStorage, progress, updates } = await startedProgress()
    await migrationStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 5 })

    await progress.report(RUNNING)

    expect(shownFigures(updates)).toEqual([{ job: [5, 0, 0, 20], step: null }])
  })

  it('leaves out what an earlier job processed, and what is not copied', async () => {
    const { observedStorage, progress, updates } = await startedProgress()
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 8 })
    await observedStorage.markPlaylistProcessed('Rock')
    const followedPlaylist = {
      kind: 'to-follow',
      playlist: playlistToCopy('Pop', []).playlist,
    } as const

    await progress.start({
      playlists: [ROCK, followedPlaylist, playlistToCopy('Jazz', migratableEntries(3))],
      categories: JOB.categories,
    })
    await progress.report(RUNNING)

    expect(shownFigures(updates).at(-1)).toEqual({ job: [0, 0, 0, 13], step: null })
  })

  it('adds what a retry repeats from an earlier job', async () => {
    const { observedStorage, progress, updates } = await startedProgress()
    const refusedEntries = [refusedAt(0)]
    const addition = { ...NOTHING_ADDED, confirmedCount: 7, refusedEntries }
    await observedStorage.saveAdditionProgress('Rock', addition)
    await observedStorage.markPlaylistProcessed('Rock')
    await progress.start(JOB)

    await progress.startRetry({ ...JOB, categories: [] })
    await progress.report(RUNNING)
    await progress.startRetry(JOB)
    await observedStorage.saveAdditionProgress('Rock', { ...NOTHING_ADDED, confirmedCount: 8 })

    expect(shownFigures(updates).slice(-2)).toEqual([
      { job: [7, 2, 1, 20], step: null },
      { job: [8, 2, 0, 20], step: [8, 2, 0, 10] },
    ])
  })

  it('says nothing about a playlist that is not in the job', async () => {
    const { observedStorage, updates } = await startedProgress()

    await observedStorage.saveAdditionProgress('Jazz', { ...NOTHING_ADDED, confirmedCount: 3 })

    expect(updates).toEqual([])
  })
})
