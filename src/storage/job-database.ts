import { StorageError } from '../engine/storage-error.ts'
import { requestResult, SCHEMA_VERSION, StoredRecords } from './stored-records.ts'

export const DATABASE_NAME = 'spotmig'
export const DEMO_DATABASE_NAME = `${DATABASE_NAME}:demo`
export const OBJECT_STORE_NAME = 'records'

const VERSION_INDEX_NAME = 'schemaVersion'

export interface IndexedDbEnvironment {
  readonly indexedDB: Pick<IDBFactory, 'open'>
  readonly IDBKeyRange: typeof IDBKeyRange
}

export class SavedByNewerVersionError extends Error {
  override readonly name = 'SavedByNewerVersionError'
}

type RecordsWork<Result> = (records: StoredRecords) => Promise<Result>

async function withStorageError<Result>(use: () => Promise<Result>): Promise<Result> {
  try {
    return await use()
  } catch (error) {
    throw error instanceof DOMException ? new StorageError(error) : error
  }
}

async function openedDatabase(
  environment: IndexedDbEnvironment,
  databaseName: string,
): Promise<IDBDatabase> {
  const request = environment.indexedDB.open(databaseName)
  request.addEventListener('upgradeneeded', () => {
    const objectStore = request.result.createObjectStore(OBJECT_STORE_NAME)
    objectStore.createIndex(VERSION_INDEX_NAME, VERSION_INDEX_NAME)
  })
  return requestResult(request)
}

function transactionEnd(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => {
      resolve()
    })
    transaction.addEventListener('abort', () => {
      reject(
        transaction.error ??
          new DOMException('a change of the stored job was undone', 'AbortError'),
      )
    })
  })
}

export class JobDatabase {
  private readonly database: IDBDatabase
  private readonly keyRange: typeof IDBKeyRange

  private constructor(database: IDBDatabase, keyRange: typeof IDBKeyRange) {
    this.database = database
    this.keyRange = keyRange
  }

  static async open(
    environment: IndexedDbEnvironment,
    databaseName = DATABASE_NAME,
  ): Promise<JobDatabase> {
    try {
      const database = await openedDatabase(environment, databaseName)
      return new JobDatabase(database, environment.IDBKeyRange)
    } catch (error) {
      throw new StorageError(error)
    }
  }

  read<Result>(work: RecordsWork<Result>): Promise<Result> {
    return withStorageError(() => {
      const transaction = this.database.transaction(OBJECT_STORE_NAME, 'readonly')
      return work(this.storedRecords(transaction.objectStore(OBJECT_STORE_NAME)))
    })
  }

  change(work: RecordsWork<void>): Promise<void> {
    return withStorageError(async () => {
      const transaction = this.changeTransaction()
      await Promise.all([this.runOrUndo(work, transaction), transactionEnd(transaction)])
    })
  }

  isSavedByNewerVersion(): Promise<boolean> {
    return withStorageError(() =>
      this.hasNewerRecord(this.database.transaction(OBJECT_STORE_NAME, 'readonly')),
    )
  }

  discardJob(): Promise<void> {
    return withStorageError(async () => {
      const transaction = this.changeTransaction()
      transaction.objectStore(OBJECT_STORE_NAME).clear()
      await transactionEnd(transaction)
    })
  }

  close(): void {
    this.database.close()
  }

  private storedRecords(objectStore: IDBObjectStore): StoredRecords {
    return new StoredRecords(objectStore, this.keyRange, `${this.database.name}:`)
  }

  private changeTransaction(): IDBTransaction {
    return this.database.transaction(OBJECT_STORE_NAME, 'readwrite', { durability: 'strict' })
  }

  private async runOrUndo(work: RecordsWork<void>, transaction: IDBTransaction): Promise<void> {
    try {
      if (await this.hasNewerRecord(transaction)) {
        throw new SavedByNewerVersionError('a newer version of the app saved the job')
      }
      await work(this.storedRecords(transaction.objectStore(OBJECT_STORE_NAME)))
    } catch (error) {
      if (transaction.error !== null) {
        throw transaction.error
      }
      transaction.abort()
      throw error
    }
  }

  private async hasNewerRecord(transaction: IDBTransaction): Promise<boolean> {
    const newerVersions = this.keyRange.lowerBound(SCHEMA_VERSION, true)
    const index = transaction.objectStore(OBJECT_STORE_NAME).index(VERSION_INDEX_NAME)
    return (await requestResult(index.count(newerVersions))) > 0
  }
}
