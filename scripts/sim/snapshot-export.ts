import { writeFile } from 'node:fs/promises'

import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'

export async function exportSnapshot(snapshot: SourceSnapshot, file: string): Promise<void> {
  try {
    await writeFile(file, `${JSON.stringify(snapshot, null, 2)}\n`)
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error)
    throw new Error(`the snapshot could not be written to ${file}: ${cause}`, { cause: error })
  }
}
