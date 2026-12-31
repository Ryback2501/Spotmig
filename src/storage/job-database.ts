import { requestResult, SCHEMA_VERSION, StoredRecords } from './stored-records.ts'

export const DATABASE_NAME = 'spotmig'
export const DEMO_DATABASE_NAME = `${DATABASE_NAME}:demo`
export const OBJECT_STORE_NAME = 'records'

const VERSION_INDEX_NAME = 'schemaVersion'

export interface IndexedDbEnvironment {
  readonly indexedDB: IDBFactory
  readonly IDBKeyRange: typeof IDBKeyRange
}

export class SavedByNewerVersionError extends Error {
  override readonly name = 'SavedByNewerVersionError'
}

type RecordsWork<Result> = (records: StoredRecords) => Promise<Result>

function transactionEnd(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => {
      resolve()
    })
    transaction.addEventListener('abort', () => {
      reject(transaction.error ?? new Error('a change of the stored job was undone'))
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
    { indexedDB, IDBKeyRange }: IndexedDbEnvironment,
    databaseName = DATABASE_NAME,
  ): Promise<JobDatabase> {
    const request = indexedDB.open(databaseName)
    request.addEventListener('upgradeneeded', () => {
      const objectStore = request.result.createObjectStore(OBJECT_STORE_NAME)
      objectStore.createIndex(VERSION_INDEX_NAME, VERSION_INDEX_NAME)
    })
    return new JobDatabase(await requestResult(request), IDBKeyRange)
  }

  read<Result>(work: RecordsWork<Result>): Promise<Result> {
    const objectStore = this.database
      .transaction(OBJECT_STORE_NAME, 'readonly')
      .objectStore(OBJECT_STORE_NAME)
    return work(this.storedRecords(objectStore))
  }

  async change(work: RecordsWork<void>): Promise<void> {
    const transaction = this.changeTransaction()
    await Promise.all([this.runOrUndo(work, transaction), transactionEnd(transaction)])
  }

  isSavedByNewerVersion(): Promise<boolean> {
    return this.hasNewerRecord(this.database.transaction(OBJECT_STORE_NAME, 'readonly'))
  }

  async discardJob(): Promise<void> {
    const transaction = this.changeTransaction()
    transaction.objectStore(OBJECT_STORE_NAME).clear()
    await transactionEnd(transaction)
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
