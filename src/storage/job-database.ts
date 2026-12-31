import { requestResult, SCHEMA_VERSION, StoredRecords } from './stored-records.ts'

export const DATABASE_NAME = 'spotmig'
export const OBJECT_STORE_NAME = 'records'

const VERSION_INDEX_NAME = 'schemaVersion'

export interface IndexedDbEnvironment {
  readonly indexedDB: IDBFactory
  readonly IDBKeyRange: typeof IDBKeyRange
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

  static async open({ indexedDB, IDBKeyRange }: IndexedDbEnvironment): Promise<JobDatabase> {
    const request = indexedDB.open(DATABASE_NAME)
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
    return work(new StoredRecords(objectStore, this.keyRange))
  }

  async change(work: RecordsWork<void>): Promise<void> {
    const transaction = this.database.transaction(OBJECT_STORE_NAME, 'readwrite')
    const records = new StoredRecords(transaction.objectStore(OBJECT_STORE_NAME), this.keyRange)
    const undoneWork = async (): Promise<void> => {
      try {
        await work(records)
      } catch (error) {
        transaction.abort()
        throw error
      }
    }
    await Promise.all([undoneWork(), transactionEnd(transaction)])
  }

  async isSavedByNewerVersion(): Promise<boolean> {
    const newerVersions = this.keyRange.lowerBound(SCHEMA_VERSION, true)
    const index = this.database
      .transaction(OBJECT_STORE_NAME, 'readonly')
      .objectStore(OBJECT_STORE_NAME)
      .index(VERSION_INDEX_NAME)
    return (await requestResult(index.count(newerVersions))) > 0
  }

  async discardJob(): Promise<void> {
    const transaction = this.database.transaction(OBJECT_STORE_NAME, 'readwrite')
    transaction.objectStore(OBJECT_STORE_NAME).clear()
    await transactionEnd(transaction)
  }

  close(): void {
    this.database.close()
  }
}
