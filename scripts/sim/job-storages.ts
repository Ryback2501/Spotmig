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
import type { StorageKind } from './storage-options.ts'

export interface JobStorages {
  readonly jobStorage: JobStorage
  readonly snapshotStorage: SnapshotStorage
  readonly migrationStorage: MigrationStorage
  readonly simulatedDatabase: SimulatedDatabase | undefined
}

function memoryStorages(): JobStorages {
  return {
    jobStorage: new MemoryJobStorage(),
    snapshotStorage: new MemorySnapshotStorage(),
    migrationStorage: new MemoryMigrationStorage(),
    simulatedDatabase: undefined,
  }
}

async function indexedDbStorages(): Promise<JobStorages> {
  const simulatedDatabase = await SimulatedDatabase.open()
  const { jobDatabase } = simulatedDatabase
  return {
    jobStorage: new IndexedDbJobStorage(jobDatabase),
    snapshotStorage: new IndexedDbSnapshotStorage(jobDatabase),
    migrationStorage: new IndexedDbMigrationStorage(jobDatabase),
    simulatedDatabase,
  }
}

export function openedJobStorages(storageKind: StorageKind): Promise<JobStorages> {
  return storageKind === 'memory' ? Promise.resolve(memoryStorages()) : indexedDbStorages()
}
