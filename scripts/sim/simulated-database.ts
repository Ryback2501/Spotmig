import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'

import { type IndexedDbEnvironment, JobDatabase } from '../../src/storage/job-database.ts'
import { SCHEMA_VERSION } from '../../src/storage/stored-records.ts'
import { type RawRecord, saveRecords, storedRecords } from './raw-records.ts'

const NEWER_VERSION = SCHEMA_VERSION + 1
const NEWER_JOB: readonly RawRecord[] = [
  {
    key: 'spotmig:account-profile-by-role',
    record: {
      schemaVersion: NEWER_VERSION,
      value: { SOURCE: 'demo-source-account', DESTINATION: 'demo-destination-account' },
    },
  },
  {
    key: 'spotmig:pause',
    record: { schemaVersion: NEWER_VERSION, value: { state: 'paused' } },
  },
]

export class SimulatedDatabase {
  readonly jobDatabase: JobDatabase
  private readonly environment: IndexedDbEnvironment

  private constructor(jobDatabase: JobDatabase, environment: IndexedDbEnvironment) {
    this.jobDatabase = jobDatabase
    this.environment = environment
  }

  static async open(): Promise<SimulatedDatabase> {
    const environment = { indexedDB: new IDBFactory(), IDBKeyRange }
    return new SimulatedDatabase(await JobDatabase.open(environment), environment)
  }

  static async openWith(rawRecords: readonly RawRecord[]): Promise<SimulatedDatabase> {
    const { jobDatabase, environment } = await SimulatedDatabase.open()
    await saveRecords(environment, rawRecords)
    jobDatabase.close()
    return new SimulatedDatabase(await JobDatabase.open(environment), environment)
  }

  seedNewerJob(): Promise<void> {
    return saveRecords(this.environment, NEWER_JOB)
  }

  records(): Promise<readonly RawRecord[]> {
    return storedRecords(this.environment)
  }

  async recordLines(): Promise<readonly string[]> {
    const rawRecords = await this.records()
    return [
      `Stored records: ${rawRecords.length}`,
      ...rawRecords.map(({ key, record: { schemaVersion, value } }) =>
        [String(key), `schemaVersion ${schemaVersion}`, JSON.stringify(value)].join('  '),
      ),
    ]
  }
}
