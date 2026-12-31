import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import { closingLines } from './closing-lines.ts'
import { exportJson } from './json-export.ts'
import { SimulatedJob } from './simulated-job.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { simulatedRun } from './simulated-run.ts'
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
  await exportJson(snapshot, exportFile, 'snapshot')
  return [...shownLines, `Snapshot exported to ${exportFile}`]
}

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const options = snapshotOptions(commandLine)
  const lines: string[] = []
  const print = (line: string): number => lines.push(line)
  const run = simulatedRun(options.runOptions, print, options.runStops)
  const simulatedJob = new SimulatedJob(run, options.resumeOptions)
  const simulatedSnapshot = new SimulatedSnapshot(simulatedJob, run.progressListener)
  const outcome = await simulatedSnapshot.take()
  if (outcome.status === 'finished') {
    lines.push(...(await resultLines(await simulatedSnapshot.result(), options)))
  }
  lines.push(...(await closingLines(outcome, run)))
  return lines.join('\n')
}
