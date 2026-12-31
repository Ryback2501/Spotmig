import {
  DATABASE_NAME,
  type IndexedDbEnvironment,
  OBJECT_STORE_NAME,
} from '../../src/storage/job-database.ts'
import { requestResult, type StoredRecord } from '../../src/storage/stored-records.ts'

export interface RawRecord {
  readonly key: IDBValidKey
  readonly record: StoredRecord<unknown>
}

async function openedObjectStore(
  { indexedDB }: IndexedDbEnvironment,
  mode: IDBTransactionMode,
  databaseName = DATABASE_NAME,
): Promise<IDBObjectStore> {
  const database = await requestResult(indexedDB.open(databaseName))
  return database.transaction(OBJECT_STORE_NAME, mode).objectStore(OBJECT_STORE_NAME)
}

export async function storedRecords(
  environment: IndexedDbEnvironment,
  databaseName = DATABASE_NAME,
): Promise<readonly RawRecord[]> {
  const objectStore = await openedObjectStore(environment, 'readonly', databaseName)
  const [keys, records] = await Promise.all([
    requestResult(objectStore.getAllKeys()),
    requestResult<StoredRecord<unknown>[]>(objectStore.getAll()),
  ])
  return records.flatMap((record, index) => {
    const key = keys[index]
    return key === undefined ? [] : [{ key, record }]
  })
}

export async function saveRecords(
  environment: IndexedDbEnvironment,
  rawRecords: readonly RawRecord[],
): Promise<void> {
  const objectStore = await openedObjectStore(environment, 'readwrite')
  await Promise.all(
    rawRecords.map(({ key, record }) => requestResult(objectStore.put(record, key))),
  )
}
