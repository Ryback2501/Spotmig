import { describe, expect, it } from 'vitest'

import { NOTHING_ADDED } from '../src/engine/addition-progress.ts'
import type { JobStorage } from '../src/engine/job-storage.ts'
import type { JobStep } from '../src/engine/job-step.ts'
import type { MigrationStorage } from '../src/engine/migration-storage.ts'
import { NOTHING_SAVED } from '../src/engine/saving-progress.ts'
import type { CategoryPage, Page, SnapshotStorage } from '../src/engine/snapshot-storage.ts'
import { IndexedDbJobStorage } from '../src/storage/indexed-db-job-storage.ts'
import { IndexedDbMigrationStorage } from '../src/storage/indexed-db-migration-storage.ts'
import { IndexedDbSnapshotStorage } from '../src/storage/indexed-db-snapshot-storage.ts'
import { JobDatabase } from '../src/storage/job-database.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { DESTINATION_IDS, SOURCE_IDS } from './account-parts.ts'
import { newIndexedDb } from './new-indexed-db.ts'
import { playlistNamed } from './small-snapshot.ts'

interface Storages {
  readonly jobStorage: JobStorage
  readonly snapshotStorage: SnapshotStorage
  readonly migrationStorage: MigrationStorage
}

function memoryStorages(): Promise<Storages> {
  return Promise.resolve({
    jobStorage: new MemoryJobStorage(),
    snapshotStorage: new MemorySnapshotStorage(),
    migrationStorage: new MemoryMigrationStorage(),
  })
}

async function indexedDbStorages(): Promise<Storages> {
  const database = await JobDatabase.open(newIndexedDb())
  return {
    jobStorage: new IndexedDbJobStorage(database),
    snapshotStorage: new IndexedDbSnapshotStorage(database),
    migrationStorage: new IndexedDbMigrationStorage(database),
  }
}

function pageOf<Value>(...values: readonly Value[]): Page<Value> {
  return { values, nextOffset: null }
}

function categoryPage(nextStart: string | null): CategoryPage {
  return { entries: [], nextStart }
}

async function saveAlbumPages(
  snapshotStorage: SnapshotStorage,
  pages: readonly CategoryPage[],
): Promise<void> {
  for (const page of pages) {
    await snapshotStorage.saveCategoryPage('albums', page)
  }
}

const COMPARED = { status: 'compared', matchCount: 1, regionalCount: 0, failedEntries: [] } as const
const STEP: JobStep = {
  container: { kind: 'category', name: 'albums' },
  migratableCount: 1,
  figures: { migratedCount: 0, skippedCount: 0, failedCount: 0, totalCount: 1 },
  isProcessed: false,
}
const LATEST_RUN = {
  kind: 'retry',
  playlistIds: ['rock'],
  categoryNames: ['albums'],
  likedOrder: 'exact',
  hasEnded: false,
} as const

describe.each([
  ['in memory', memoryStorages],
  ['in IndexedDB', indexedDbStorages],
])('the storage of a job %s', (_name, openStorages) => {
  it('has nothing at the start', async () => {
    const { jobStorage, snapshotStorage, migrationStorage } = await openStorages()

    expect(await jobStorage.isSavedByNewerVersion()).toBe(false)
    expect(await jobStorage.wait()).toBeNull()
    expect(await jobStorage.accountProfileByRole()).toBeNull()
    expect(await jobStorage.pause()).toBeNull()
    expect(await snapshotStorage.accountIds()).toBeNull()
    expect(await snapshotStorage.playlistPages()).toEqual([])
    expect(await snapshotStorage.playlistReading('rock')).toBeNull()
    expect(await snapshotStorage.isCategoryUnavailable('albums')).toBe(false)
    expect(await migrationStorage.existingPlaylistIds()).toBeNull()
    expect(await migrationStorage.copyIds()).toEqual([])
    expect(await migrationStorage.processedPlaylistIds()).toEqual([])
    expect(await migrationStorage.replacedCopyCount('rock')).toBe(0)
    expect(await migrationStorage.jobSteps()).toEqual([])
    expect(await migrationStorage.latestRun()).toBeNull()
  })

  it('keeps how a run was started, with its steps, and that it has ended', async () => {
    const { migrationStorage } = await openStorages()

    await migrationStorage.startRun(LATEST_RUN, [STEP])

    expect(await migrationStorage.latestRun()).toEqual(LATEST_RUN)
    expect(await migrationStorage.jobSteps()).toEqual([STEP])
    await migrationStorage.endRun()
    expect(await migrationStorage.latestRun()).toEqual({ ...LATEST_RUN, hasEnded: true })
  })

  it('keeps the wait, the accounts and the pause of a job', async () => {
    const { jobStorage } = await openStorages()
    const accountProfileByRole = {
      SOURCE: { accountIds: SOURCE_IDS, displayName: 'Ana' },
      DESTINATION: { accountIds: DESTINATION_IDS, displayName: 'Ana’s new one' },
    }

    await jobStorage.saveWait({ end: 5, reason: 'rate-limit' })
    await jobStorage.saveAccountProfileByRole(accountProfileByRole)
    await jobStorage.savePause({ state: 'paused' })

    expect(await jobStorage.wait()).toEqual({ end: 5, reason: 'rate-limit' })
    expect(await jobStorage.accountProfileByRole()).toEqual(accountProfileByRole)
    expect(await jobStorage.pause()).toEqual({ state: 'paused' })
    await jobStorage.clearPause()
    expect(await jobStorage.pause()).toBeNull()
  })

  it('keeps the pages of the snapshot in order, each list on its own', async () => {
    const { snapshotStorage } = await openStorages()
    const pages = Array.from({ length: 11 }, (_, index) => categoryPage(String(index)))

    await snapshotStorage.saveAccountIds({ accountId: 'one', userId: 'user' })
    await snapshotStorage.savePlaylistPage(pageOf(playlistNamed('Rock')))
    await snapshotStorage.savePlaylistPage(pageOf(playlistNamed('Jazz')))
    await snapshotStorage.saveEntryPage('rock', pageOf())
    await snapshotStorage.saveEntryPage('rock-2', { values: [], nextOffset: 7 })
    await saveAlbumPages(snapshotStorage, pages)

    expect(await snapshotStorage.accountIds()).toEqual({ accountId: 'one', userId: 'user' })
    expect(await snapshotStorage.playlistPages()).toEqual([
      pageOf(playlistNamed('Rock')),
      pageOf(playlistNamed('Jazz')),
    ])
    expect(await snapshotStorage.entryPages('rock')).toEqual([pageOf()])
    expect(await snapshotStorage.categoryPages('albums')).toEqual(pages)
    expect(await snapshotStorage.categoryPages('artists')).toEqual([])
  })

  it('drops the pages of a playlist that is read again, and of a refused category', async () => {
    const { snapshotStorage } = await openStorages()
    const reading = { status: 'reading', attempt: 2, version: 'version-2' } as const
    await snapshotStorage.saveEntryPage('rock', pageOf())
    await snapshotStorage.saveEntryPage('jazz', pageOf())
    await snapshotStorage.saveCategoryPage('albums', categoryPage(null))

    await snapshotStorage.startPlaylistReading('rock', reading)
    await snapshotStorage.markCategoryUnavailable('albums')

    expect(await snapshotStorage.playlistReading('rock')).toEqual(reading)
    expect(await snapshotStorage.entryPages('rock')).toEqual([])
    expect(await snapshotStorage.entryPages('jazz')).toEqual([pageOf()])
    expect(await snapshotStorage.categoryPages('albums')).toEqual([])
    expect(await snapshotStorage.isCategoryUnavailable('albums')).toBe(true)
    await snapshotStorage.finishPlaylistReading('rock', { ...reading, status: 'complete' })
    expect(await snapshotStorage.playlistReading('rock')).toMatchObject({ status: 'complete' })
  })

  it('keeps the work of a playlist, and the order in which playlists were processed', async () => {
    const { migrationStorage } = await openStorages()
    const progress = { ...NOTHING_ADDED, confirmedCount: 1 }

    await migrationStorage.saveExistingPlaylistIds(['old'])
    await migrationStorage.startPlaylistCreation('rock')
    await migrationStorage.startPlaylistCreation('jazz')
    await migrationStorage.cancelPlaylistCreation('jazz')
    await migrationStorage.saveDestinationPlaylistId('rock', 'copy-1')
    await migrationStorage.saveAdditionProgress('rock', progress)
    await migrationStorage.savePlaylistVerification('rock', COMPARED)
    await migrationStorage.markPlaylistProcessed('rock')
    await migrationStorage.markPlaylistProcessed('jazz')
    await migrationStorage.markPlaylistProcessed('rock')

    expect(await migrationStorage.existingPlaylistIds()).toEqual(['old'])
    expect(await migrationStorage.hasStartedPlaylistCreation('rock')).toBe(true)
    expect(await migrationStorage.hasStartedPlaylistCreation('jazz')).toBe(false)
    expect(await migrationStorage.destinationPlaylistId('rock')).toBe('copy-1')
    expect(await migrationStorage.destinationPlaylistId('jazz')).toBeNull()
    expect(await migrationStorage.additionProgress('rock')).toEqual(progress)
    expect(await migrationStorage.playlistVerification('rock')).toEqual(COMPARED)
    expect(await migrationStorage.processedPlaylistIds()).toEqual(['rock', 'jazz'])
  })

  it('forgets a replaced copy, except its id and that it was replaced', async () => {
    const { migrationStorage } = await openStorages()
    await migrationStorage.startPlaylistCreation('rock')
    await migrationStorage.saveDestinationPlaylistId('rock', 'copy-1')
    await migrationStorage.saveAdditionProgress('rock', NOTHING_ADDED)
    await migrationStorage.savePlaylistVerification('rock', COMPARED)
    await migrationStorage.markPlaylistProcessed('rock')
    await migrationStorage.markPlaylistProcessed('jazz')

    await migrationStorage.replacePlaylistCopy('rock')
    await migrationStorage.saveDestinationPlaylistId('rock', 'copy-2')
    await migrationStorage.replacePlaylistCopy('rock')

    expect(await migrationStorage.hasStartedPlaylistCreation('rock')).toBe(false)
    expect(await migrationStorage.destinationPlaylistId('rock')).toBeNull()
    expect(await migrationStorage.additionProgress('rock')).toBeNull()
    expect(await migrationStorage.playlistVerification('rock')).toBeNull()
    expect(await migrationStorage.processedPlaylistIds()).toEqual(['jazz'])
    expect(await migrationStorage.copyIds()).toEqual(['copy-1', 'copy-2'])
    expect(await migrationStorage.replacedCopyCount('rock')).toBe(2)
  })

  it('keeps the work of a category and the steps of the job', async () => {
    const { migrationStorage } = await openStorages()
    const progress = { ...NOTHING_SAVED, processedCount: 40 }

    await migrationStorage.saveSavingProgress('albums', progress)
    await migrationStorage.saveCategoryResult('podcasts', { status: 'unavailable' })
    await migrationStorage.saveJobSteps([STEP])

    expect(await migrationStorage.savingProgress('albums')).toEqual(progress)
    expect(await migrationStorage.savingProgress('podcasts')).toBeNull()
    expect(await migrationStorage.categoryResult('podcasts')).toEqual({ status: 'unavailable' })
    expect(await migrationStorage.categoryResult('albums')).toBeNull()
    expect(await migrationStorage.jobSteps()).toEqual([STEP])
  })
})
