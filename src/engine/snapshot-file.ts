import { jsonFileText } from './json-file.ts'
import type { SourceSnapshot } from './source-snapshot.ts'

export function snapshotFileText(snapshot: SourceSnapshot): string {
  return jsonFileText(snapshot)
}

export function snapshotFileName(date: Date): string {
  const year = String(date.getFullYear())
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `spotmig-snapshot-${year}-${month}-${day}.json`
}
