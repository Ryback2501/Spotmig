import type { AdditionProgress } from '../engine/addition-progress.ts'
import type { CategoryResult } from '../engine/category-result.ts'
import type { JobPause } from '../engine/job-pause.ts'
import type { AccountProfileByRole } from '../engine/job-storage.ts'
import type { JobStep } from '../engine/job-step.ts'
import type { LatestRun } from '../engine/latest-run.ts'
import type { PlaylistVerification } from '../engine/playlist-verification.ts'
import type { SavingProgress } from '../engine/saving-progress.ts'
import type {
  CategoryPage,
  Page,
  Playlist,
  PlaylistEntry,
  PlaylistReading,
} from '../engine/snapshot-storage.ts'
import type { DemoProblem } from '../fake/demo-problems.ts'
import type { AccountIds } from '../spotify/account-ids.ts'
import type { AccountRequest } from '../spotify/http-client.ts'
import type { Wait } from '../spotify/stored-wait.ts'

export const SCHEMA_VERSION = 1

const PAGE_NUMBER_LENGTH = 6

export interface StoredRecord<Value> {
  readonly schemaVersion: number
  readonly value: Value
}

interface PageValues {
  readonly 'playlist-page': Page<Playlist>
  readonly 'entry-page': Page<PlaylistEntry>
  readonly 'category-page': CategoryPage
  readonly 'demo-write': AccountRequest
}

interface RecordValues {
  readonly wait: Wait
  readonly 'account-profile-by-role': AccountProfileByRole
  readonly pause: JobPause
  readonly 'open-persistence-warning': true
  readonly 'snapshot-account-ids': AccountIds
  readonly 'playlist-reading': PlaylistReading
  readonly 'unavailable-category': true
  readonly 'existing-playlist-ids': readonly string[]
  readonly 'started-playlist-creation': true
  readonly 'copy-ids': readonly string[]
  readonly 'destination-playlist-id': string
  readonly 'addition-progress': AdditionProgress
  readonly 'playlist-verification': PlaylistVerification
  readonly 'processed-playlist-ids': readonly string[]
  readonly 'replaced-copy-count': number
  readonly 'saving-progress': SavingProgress
  readonly 'category-result': CategoryResult
  readonly 'job-steps': readonly JobStep[]
  readonly 'latest-run': LatestRun
  readonly 'struck-demo-problems': readonly DemoProblem[]
}

export function requestResult<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => {
      resolve(request.result)
    })
    request.addEventListener('error', () => {
      reject(request.error ?? new Error('a request to the stored job failed'))
    })
  })
}

export class StoredRecords {
  private readonly objectStore: IDBObjectStore
  private readonly keyRange: typeof IDBKeyRange
  private readonly keyPrefix: string

  constructor(objectStore: IDBObjectStore, keyRange: typeof IDBKeyRange, keyPrefix: string) {
    this.objectStore = objectStore
    this.keyRange = keyRange
    this.keyPrefix = keyPrefix
  }

  async value<Name extends keyof RecordValues>(
    name: Name,
    id?: string,
  ): Promise<RecordValues[Name] | null> {
    const record: StoredRecord<RecordValues[Name]> | undefined = await requestResult(
      this.objectStore.get(this.recordKey(name, id)),
    )
    return record?.value ?? null
  }

  save<Name extends keyof RecordValues>(
    name: Name,
    value: RecordValues[Name],
    id?: string,
  ): Promise<void> {
    return this.put(this.recordKey(name, id), value)
  }

  async delete(name: keyof RecordValues, id?: string): Promise<void> {
    await requestResult(this.objectStore.delete(this.recordKey(name, id)))
  }

  async pages<Name extends keyof PageValues>(
    name: Name,
    id?: string,
  ): Promise<readonly PageValues[Name][]> {
    const records: readonly StoredRecord<PageValues[Name]>[] = await requestResult(
      this.objectStore.getAll(this.pageRange(name, id)),
    )
    return records.map(({ value }) => value)
  }

  async addPage<Name extends keyof PageValues>(
    name: Name,
    page: PageValues[Name],
    id?: string,
  ): Promise<void> {
    const pageCount = await requestResult(this.objectStore.count(this.pageRange(name, id)))
    const pageNumber = String(pageCount).padStart(PAGE_NUMBER_LENGTH, '0')
    await this.put(`${this.recordKey(name, id)}:${pageNumber}`, page)
  }

  async deletePages(name: keyof PageValues, id: string): Promise<void> {
    await requestResult(this.objectStore.delete(this.pageRange(name, id)))
  }

  private recordKey(name: string, id: string | undefined): string {
    const key = `${this.keyPrefix}${name}`
    return id === undefined ? key : `${key}:${id}`
  }

  private async put(key: string, value: unknown): Promise<void> {
    const record: StoredRecord<unknown> = { schemaVersion: SCHEMA_VERSION, value }
    await requestResult(this.objectStore.put(record, key))
  }

  private pageRange(name: string, id: string | undefined): IDBKeyRange {
    const firstKey = `${this.recordKey(name, id)}:`
    return this.keyRange.bound(firstKey, `${firstKey}\uffff`)
  }
}
