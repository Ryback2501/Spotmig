import { describe, expect, it } from 'vitest'

import { NOTHING_ADDED, type RefusedEntry } from '../src/engine/addition-progress.ts'
import { EditedPlaylists } from '../src/engine/edited-playlists.ts'
import { finalReport } from '../src/engine/final-report.ts'
import { MigrationProgress } from '../src/engine/migration-progress.ts'
import type { MigrationJob } from '../src/engine/migration.ts'
import type { PlaylistItem } from '../src/engine/snapshot-storage.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import {
  categoryOf,
  migratableEntries,
  playlistNamed,
  playlistToCopy,
  unavailableEntry,
} from './small-snapshot.ts'

const ROCK = playlistToCopy('Rock', [...migratableEntries(3), unavailableEntry(3)])
const ROCK_JOB: MigrationJob = { playlists: [ROCK], categories: [] }
const COMPARED = { status: 'compared', matchCount: 3, regionalCount: 0, failedEntries: [] } as const
const EDITED = { status: 'edited-in-destination', expectedCount: 1, foundCount: 2 } as const
const SKIPPED_ITEM = { position: 3, itemName: null, reason: 'unavailable' }
const NOT_ENDED = 'the job has not ended: "Rock" is not processed'
const CHANGING_PLAYLIST = {
  kind: 'skipped',
  playlist: playlistNamed('Focus'),
  reason: 'source-changing',
} as const

function songAt(position: number): PlaylistItem {
  const uri = `spotify:track:${position}`
  return { uri, type: 'track', name: `Song ${position}`, artists: [], coverUrl: null }
}

function refusedAt(position: number): RefusedEntry {
  return { position, reason: 'rejected-by-spotify', status: 400, item: songAt(position) }
}

async function startedJob(job: MigrationJob) {
  const migrationStorage = new MemoryMigrationStorage()
  const progress = new MigrationProgress(migrationStorage, () => undefined)
  await progress.start(job)
  return { migrationStorage, progress, editedPlaylists: new EditedPlaylists(migrationStorage) }
}

describe('finalReport of a playlist', () => {
  it('counts the entries, and lists the skipped and failed ones in SOURCE order', async () => {
    const { migrationStorage } = await startedJob(ROCK_JOB)
    const differingEntry = {
      position: 1,
      reason: 'differs-in-destination',
      expectedItem: songAt(1),
      foundItem: null,
    } as const
    await migrationStorage.savePlaylistVerification('Rock', {
      ...COMPARED,
      failedEntries: [refusedAt(0), differingEntry],
    })
    await migrationStorage.markPlaylistProcessed('Rock')

    const report = await finalReport(ROCK_JOB, migrationStorage)

    expect(report.playlists).toEqual([
      {
        status: 'processed',
        name: 'Rock',
        figures: { migratedCount: 1, skippedCount: 1, failedCount: 2, totalCount: 4 },
        unmigratedItems: [
          { position: 0, itemName: 'Song 0', reason: 'rejected-by-spotify' },
          { position: 1, itemName: 'Song 1', reason: 'differs-in-destination' },
          SKIPPED_ITEM,
        ],
        edit: null,
        verification: { matchCount: 3, regionalCount: 0 },
      },
    ])
    expect(report.canRetry).toBe(true)
  })

  it('names the choice for a playlist that was left edited, and offers no retry for it', async () => {
    const { migrationStorage, editedPlaylists } = await startedJob(ROCK_JOB)
    await migrationStorage.saveAdditionProgress('Rock', {
      ...NOTHING_ADDED,
      confirmedCount: 1,
      refusedEntries: [refusedAt(0)],
    })
    await migrationStorage.savePlaylistVerification('Rock', EDITED)
    await migrationStorage.markPlaylistProcessed('Rock')
    await editedPlaylists.skip(ROCK)

    const report = await finalReport(ROCK_JOB, migrationStorage)

    expect(report.playlists).toEqual([
      {
        status: 'processed',
        name: 'Rock',
        figures: { migratedCount: 1, skippedCount: 1, failedCount: 2, totalCount: 4 },
        unmigratedItems: [
          { position: 0, itemName: 'Song 0', reason: 'rejected-by-spotify' },
          { position: 2, itemName: 'Song 2', reason: 'edited-in-destination' },
          SKIPPED_ITEM,
        ],
        edit: { reason: 'edited-in-destination', choice: 'skip', replacedCopyCount: 0 },
        verification: null,
      },
    ])
    expect(report.canRetry).toBe(false)
  })

  it('says how many edited copies are still there after a fresh copy', async () => {
    const { migrationStorage, editedPlaylists } = await startedJob(ROCK_JOB)
    await migrationStorage.savePlaylistVerification('Rock', EDITED)
    await editedPlaylists.copyAgain(ROCK)
    await migrationStorage.savePlaylistVerification('Rock', COMPARED)
    await migrationStorage.markPlaylistProcessed('Rock')

    const report = await finalReport(ROCK_JOB, migrationStorage)

    expect(report.playlists).toMatchObject([
      {
        figures: { migratedCount: 3, skippedCount: 1, failedCount: 0 },
        edit: { reason: 'edited-in-destination', choice: 'fresh-copy', replacedCopyCount: 1 },
      },
    ])
  })

  it('remembers the first edited copy when the fresh one was edited and left too', async () => {
    const { migrationStorage, editedPlaylists } = await startedJob(ROCK_JOB)
    await migrationStorage.savePlaylistVerification('Rock', EDITED)
    await editedPlaylists.copyAgain(ROCK)
    await migrationStorage.savePlaylistVerification('Rock', EDITED)
    await migrationStorage.markPlaylistProcessed('Rock')
    await editedPlaylists.skip(ROCK)

    const report = await finalReport(ROCK_JOB, migrationStorage)

    expect(report.playlists).toMatchObject([{ edit: { choice: 'skip', replacedCopyCount: 1 } }])
  })

  it('reports a playlist that kept changing by its name and reason only', async () => {
    const job: MigrationJob = { playlists: [CHANGING_PLAYLIST], categories: [] }
    const { migrationStorage } = await startedJob(job)
    await migrationStorage.markPlaylistProcessed('Focus')

    const report = await finalReport(job, migrationStorage)

    expect(report.playlists).toEqual([
      { status: 'skipped', name: 'Focus', reason: 'source-changing' },
    ])
  })
})

describe('finalReport of a category', () => {
  it('lists the failed items, and offers to retry them', async () => {
    const job: MigrationJob = {
      playlists: [],
      categories: [{ name: 'podcasts', ...categoryOf(3) }],
    }
    const { migrationStorage } = await startedJob(job)
    await migrationStorage.saveCategoryResult('podcasts', {
      status: 'saved',
      savedCount: 2,
      failedItems: [
        { position: 1, reason: 'not-available-in-destination-country', item: songAt(1) },
      ],
    })

    const report = await finalReport(job, migrationStorage)

    expect(report.categories).toEqual([
      {
        status: 'processed',
        name: 'podcasts',
        figures: { migratedCount: 2, skippedCount: 0, failedCount: 1, totalCount: 3 },
        unmigratedItems: [
          { position: 1, itemName: 'Song 1', reason: 'not-available-in-destination-country' },
        ],
      },
    ])
    expect(report.canRetry).toBe(true)
  })

  it('reports a category that Spotify refused as unavailable', async () => {
    const category = { name: 'audiobooks', status: 'unavailable', entries: [] } as const
    const job: MigrationJob = { playlists: [], categories: [category] }
    const { migrationStorage } = await startedJob(job)
    await migrationStorage.saveCategoryResult('audiobooks', { status: 'unavailable' })

    const report = await finalReport(job, migrationStorage)

    expect(report.categories).toEqual([{ status: 'unavailable', name: 'audiobooks' }])
    expect(report.canRetry).toBe(false)
  })
})

describe('finalReport of a job', () => {
  it('carries both notes, even when the job had nothing to do', async () => {
    const job: MigrationJob = { playlists: [], categories: [] }
    const { migrationStorage } = await startedJob(job)

    expect(await finalReport(job, migrationStorage)).toEqual({
      figures: { migratedCount: 0, skippedCount: 0, failedCount: 0, totalCount: 0 },
      playlists: [],
      categories: [],
      notes: ['listening-progress-not-transferred', 'remove-app-access'],
      canRetry: false,
    })
  })

  it('covers only what no earlier job processed', async () => {
    const jazz = playlistToCopy('Jazz', migratableEntries(1))
    const { migrationStorage, progress } = await startedJob(ROCK_JOB)
    await migrationStorage.markPlaylistProcessed('Rock')
    await migrationStorage.markPlaylistProcessed('Focus')
    const laterJob: MigrationJob = {
      playlists: [ROCK, CHANGING_PLAYLIST, jazz],
      categories: [],
    }
    await progress.start(laterJob)
    await migrationStorage.markPlaylistProcessed('Jazz')

    const report = await finalReport(laterJob, migrationStorage)

    expect(report.playlists).toMatchObject([{ name: 'Jazz' }])
  })

  it('offers the retry of an item that failed in an earlier job', async () => {
    const { migrationStorage, progress } = await startedJob(ROCK_JOB)
    await migrationStorage.savePlaylistVerification('Rock', {
      ...COMPARED,
      failedEntries: [refusedAt(0)],
    })
    await migrationStorage.markPlaylistProcessed('Rock')
    await progress.start(ROCK_JOB)

    const report = await finalReport(ROCK_JOB, migrationStorage)

    expect(report).toMatchObject({ playlists: [], canRetry: true })
  })

  it('has no report while a playlist is not copied yet', async () => {
    const { migrationStorage } = await startedJob(ROCK_JOB)

    await expect(finalReport(ROCK_JOB, migrationStorage)).rejects.toThrow(NOT_ENDED)
  })

  it('has no report while a playlist waits for a choice', async () => {
    const { migrationStorage } = await startedJob(ROCK_JOB)
    await migrationStorage.savePlaylistVerification('Rock', EDITED)
    await migrationStorage.markPlaylistProcessed('Rock')

    await expect(finalReport(ROCK_JOB, migrationStorage)).rejects.toThrow(NOT_ENDED)
  })
})
