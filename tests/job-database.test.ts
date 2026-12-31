import { IDBDatabase } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { saveRecords, storedRecords } from '../scripts/sim/raw-records.ts'
import { NOTHING_ADDED } from '../src/engine/addition-progress.ts'
import { IndexedDbJobStorage } from '../src/storage/indexed-db-job-storage.ts'
import { IndexedDbMigrationStorage } from '../src/storage/indexed-db-migration-storage.ts'
import { IndexedDbSnapshotStorage } from '../src/storage/indexed-db-snapshot-storage.ts'
import {
  DEMO_DATABASE_NAME,
  JobDatabase,
  SavedByNewerVersionError,
} from '../src/storage/job-database.ts'
import { newIndexedDb } from './new-indexed-db.ts'

const PAUSED = { state: 'paused' } as const

function abortAsBrowser(transaction: IDBTransaction, errorName: string): void {
  Reflect.apply(Reflect.get(transaction, '_abort'), transaction, [errorName])
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('JobDatabase', () => {
  it('keeps what was saved for a later connection', async () => {
    const environment = newIndexedDb()
    const database = await JobDatabase.open(environment)
    await new IndexedDbJobStorage(database).savePause(PAUSED)
    database.close()

    const laterDatabase = await JobDatabase.open(environment)

    expect(await new IndexedDbJobStorage(laterDatabase).pause()).toEqual(PAUSED)
  })

  it('starts every key with the name of the app, and gives every record its version', async () => {
    const environment = newIndexedDb()
    const database = await JobDatabase.open(environment)
    await new IndexedDbJobStorage(database).savePause(PAUSED)
    await new IndexedDbSnapshotStorage(database).saveEntryPage('rock', {
      values: [],
      nextOffset: null,
    })
    await new IndexedDbMigrationStorage(database).saveAdditionProgress('rock', NOTHING_ADDED)

    expect(await storedRecords(environment)).toEqual([
      {
        key: 'spotmig:addition-progress:rock',
        record: { schemaVersion: 1, value: NOTHING_ADDED },
      },
      {
        key: 'spotmig:entry-page:rock:000000',
        record: { schemaVersion: 1, value: { values: [], nextOffset: null } },
      },
      { key: 'spotmig:pause', record: { schemaVersion: 1, value: PAUSED } },
    ])
  })

  it('keeps the demo apart from a real job, under its own keys', async () => {
    const environment = newIndexedDb()
    const jobStorage = new IndexedDbJobStorage(await JobDatabase.open(environment))
    await jobStorage.savePause(PAUSED)
    const demoDatabase = await JobDatabase.open(environment, DEMO_DATABASE_NAME)
    await new IndexedDbJobStorage(demoDatabase).savePause(PAUSED)
    const demoRecords = await storedRecords(environment, DEMO_DATABASE_NAME)

    await demoDatabase.discardJob()

    expect(demoRecords.map(({ key }) => key)).toEqual(['spotmig:demo:pause'])
    expect(await storedRecords(environment, DEMO_DATABASE_NAME)).toEqual([])
    expect(await jobStorage.pause()).toEqual(PAUSED)
  })

  it('notices a record of a newer version', async () => {
    const environment = newIndexedDb()
    const database = await JobDatabase.open(environment)
    const jobStorage = new IndexedDbJobStorage(database)
    await jobStorage.savePause(PAUSED)
    const isNewerBefore = await jobStorage.isSavedByNewerVersion()

    await saveRecords(environment, [
      { key: 'spotmig:anything', record: { schemaVersion: 2, value: 'new' } },
    ])

    expect(isNewerBefore).toBe(false)
    expect(await jobStorage.isSavedByNewerVersion()).toBe(true)
  })

  it('never writes into a job that a newer version saved', async () => {
    const environment = newIndexedDb()
    const database = await JobDatabase.open(environment)
    const newerRecords = [{ key: 'spotmig:job-steps', record: { schemaVersion: 2, value: 'new' } }]
    await saveRecords(environment, newerRecords)

    const change = new IndexedDbJobStorage(database).savePause(PAUSED)

    await expect(change).rejects.toThrow(SavedByNewerVersionError)
    expect(await storedRecords(environment)).toEqual(newerRecords)
  })

  it('waits until a change is on the disk', async () => {
    const database = await JobDatabase.open(newIndexedDb())
    const transactions = vi.spyOn(IDBDatabase.prototype, 'transaction')

    await new IndexedDbJobStorage(database).savePause(PAUSED)
    await database.discardJob()

    expect(transactions.mock.calls).toEqual([
      ['records', 'readwrite', { durability: 'strict' }],
      ['records', 'readwrite', { durability: 'strict' }],
    ])
  })

  it('says why the browser undid a change', async () => {
    const database = await JobDatabase.open(newIndexedDb())
    const transactions = vi.spyOn(IDBDatabase.prototype, 'transaction')

    const change = database.change(async (records) => {
      const saving = records.save('pause', PAUSED)
      abortAsBrowser(transactions.mock.results[0]?.value, 'QuotaExceededError')
      await saving
    })

    await expect(change).rejects.toMatchObject({ name: 'QuotaExceededError' })
  })

  it('saves nothing of a change that fails halfway', async () => {
    const environment = newIndexedDb()
    const database = await JobDatabase.open(environment)

    const change = database.change(async (records) => {
      await records.save('pause', PAUSED)
      throw new Error('halfway')
    })

    await expect(change).rejects.toThrow('halfway')
    expect(await storedRecords(environment)).toEqual([])
  })

  it('discards every record, and can be used again', async () => {
    const environment = newIndexedDb()
    const database = await JobDatabase.open(environment)
    const jobStorage = new IndexedDbJobStorage(database)
    await jobStorage.savePause(PAUSED)

    await database.discardJob()

    expect(await storedRecords(environment)).toEqual([])
    await jobStorage.savePause(PAUSED)
    expect(await jobStorage.pause()).toEqual(PAUSED)
  })
})
