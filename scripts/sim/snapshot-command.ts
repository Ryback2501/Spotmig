import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import { closingLines } from './closing-lines.ts'
import { InterruptingClock } from './interrupting-clock.ts'
import { outcomeLines } from './outcome-lines.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { type SimulatedRun, simulatedRun } from './simulated-run.ts'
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

async function takeSnapshot(
  simulatedSnapshot: SimulatedSnapshot,
  { isInterruptedDuringWait, resumeAfterSeconds }: SnapshotOptions,
  { spotify, print }: SimulatedRun,
): Promise<JobOutcome> {
  const waitClock = isInterruptedDuringWait ? new InterruptingClock(spotify.clock) : undefined
  const outcome = await simulatedSnapshot.take(waitClock)
  if (outcome.status !== 'paused' || resumeAfterSeconds === undefined) {
    return outcome
  }
  outcomeLines(outcome).forEach(print)
  await spotify.clock.sleep(resumeAfterSeconds * 1000)
  return simulatedSnapshot.resume()
}

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const options = snapshotOptions(commandLine)
  const lines: string[] = []
  const print = (line: string): number => lines.push(line)
  const run = simulatedRun(options.runOptions, print, options.interruptionSelector)
  const simulatedSnapshot = new SimulatedSnapshot(run, options.otherAccountRole)
  const outcome = await takeSnapshot(simulatedSnapshot, options, run)
  if (outcome.status === 'finished') {
    lines.push(...(await resultLines(await simulatedSnapshot.result(), options)))
  }
  lines.push(...(await closingLines(outcome, run)))
  return lines.join('\n')
}
