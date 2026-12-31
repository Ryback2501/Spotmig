import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import { MemoryJobStorage } from '../../src/storage/memory-job-storage.ts'
import { outcomeLines } from './outcome-lines.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { type Print, simulatedSpotify } from './simulated-spotify.ts'
import { exportSnapshot } from './snapshot-export.ts'
import { type SnapshotOptions, snapshotOptions } from './snapshot-options.ts'
import { entryLines, summaryLines } from './snapshot-report.ts'

async function resultLines(
  snapshot: SourceSnapshot,
  { shownPlaylistName, exportFile }: SnapshotOptions,
): Promise<readonly string[]> {
  const shownLines =
    shownPlaylistName === undefined
      ? summaryLines(snapshot)
      : entryLines(snapshot.playlists, shownPlaylistName)
  if (exportFile === undefined) {
    return shownLines
  }
  await exportSnapshot(snapshot, exportFile)
  return [...shownLines, `Snapshot exported to ${exportFile}`]
}

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const options = snapshotOptions(commandLine)
  const lines: string[] = []
  const print: Print = (line) => lines.push(line)
  const spotify = simulatedSpotify(options.readingOptions, options.errorOptions, print)
  const simulatedRun = { spotify, jobStorage: new MemoryJobStorage(), print }
  const simulatedSnapshot = new SimulatedSnapshot(simulatedRun)
  const outcome = await simulatedSnapshot.take(options.lastRequestNumber)
  lines.push(...outcomeLines(outcome))
  if (outcome.status === 'finished') {
    lines.push(...(await resultLines(await simulatedSnapshot.result(), options)))
  }
  return lines.join('\n')
}
