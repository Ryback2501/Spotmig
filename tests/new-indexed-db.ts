import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'

import type { IndexedDbEnvironment } from '../src/storage/job-database.ts'

export function newIndexedDb(): IndexedDbEnvironment {
  return { indexedDB: new IDBFactory(), IDBKeyRange }
}
