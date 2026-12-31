import type { JobStorage } from '../../src/engine/job-storage.ts'
import type { MigrationStorage } from '../../src/engine/migration-storage.ts'
import type { SnapshotStorage } from '../../src/engine/snapshot-storage.ts'
import { IndexedDbJobStorage } from '../../src/storage/indexed-db-job-storage.ts'
import { IndexedDbMigrationStorage } from '../../src/storage/indexed-db-migration-storage.ts'
import { IndexedDbSnapshotStorage } from '../../src/storage/indexed-db-snapshot-storage.ts'
import { MemoryJobStorage } from '../../src/storage/memory-job-storage.ts'
import { MemoryMigrationStorage } from '../../src/storage/memory-migration-storage.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { SimulatedDatabase } from './simulated-database.ts'
import type { StoreKind } from './storage-options.ts'

export interface JobStore {
  readonly jobStorage: JobStorage
  readonly snapshotStorage: SnapshotStorage
  readonly migrationStorage: MigrationStorage
  readonly simulatedDatabase: SimulatedDatabase | undefined
}

function memoryStore(): JobStore {
  return {
    jobStorage: new MemoryJobStorage(),
    snapshotStorage: new MemorySnapshotStorage(),
    migrationStorage: new MemoryMigrationStorage(),
    simulatedDatabase: undefined,
  }
}

async function indexedDbStore(): Promise<JobStore> {
  const simulatedDatabase = await SimulatedDatabase.open()
  const { jobDatabase } = simulatedDatabase
  return {
    jobStorage: new IndexedDbJobStorage(jobDatabase),
    snapshotStorage: new IndexedDbSnapshotStorage(jobDatabase),
    migrationStorage: new IndexedDbMigrationStorage(jobDatabase),
    simulatedDatabase,
  }
}

export function openedJobStore(storeKind: StoreKind): Promise<JobStore> {
  return storeKind === 'memory' ? Promise.resolve(memoryStore()) : indexedDbStore()
}
