import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import type { RawRecord } from './raw-records.ts'
import type { StoredType } from './stored-types.ts'

const SAVED_JOBS_DIRECTORY = new URL('saved-jobs/', import.meta.url)

export interface SavedJob {
  readonly typeByRecordName: Readonly<Record<string, StoredType>>
  readonly records: readonly RawRecord[]
}

export function savedJobPath(version: number): string {
  return fileURLToPath(new URL(`version-${version}.json`, SAVED_JOBS_DIRECTORY))
}

export async function savedJob(version: number): Promise<SavedJob> {
  return JSON.parse(await readFile(savedJobPath(version), 'utf8'))
}
