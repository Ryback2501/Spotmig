import { parseArgs } from 'node:util'

import { migrationPlan } from '../../src/engine/migration-plan.ts'
import { type DestinationContent, destinationDifference } from './destination-difference.ts'
import type { Interruption, InterruptionMode } from './interruption-point.ts'
import { outcomeLines, type SimulatedOutcome } from './outcome-lines.ts'
import { RUN_OPTIONS, type RunOptions, runOptions } from './run-options.ts'
import { selectionFrom } from './selection-option.ts'
import { SimulatedJob } from './simulated-job.ts'
import { SimulatedMigration } from './simulated-migration.ts'
import { type SimulatedRun, simulatedRun } from './simulated-run.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { STORAGE_OPTIONS } from './storage-options.ts'

const MODES: readonly InterruptionMode[] = ['not applied', 'applied without a response']

interface FinalState {
  readonly outcome: SimulatedOutcome
  readonly content: DestinationContent
  readonly requestCount: number
}

async function migrateEverything(run: SimulatedRun): Promise<SimulatedOutcome> {
  const simulatedJob = new SimulatedJob(run)
  const simulatedSnapshot = new SimulatedSnapshot(simulatedJob, run)
  const snapshotOutcome = await simulatedSnapshot.take()
  if (snapshotOutcome.status !== 'finished') {
    return snapshotOutcome
  }
  const snapshot = await simulatedSnapshot.result()
  const job = migrationPlan(snapshot, selectionFrom('all', snapshot.playlists))
  return new SimulatedMigration(run, simulatedJob, { likedOrder: 'fast' }).run([job])
}

async function finalState(options: RunOptions, interruption?: Interruption): Promise<FinalState> {
  const run = await simulatedRun(options, () => undefined, { interruption })
  const outcome = await migrateEverything(run)
  const { fakeSpotify } = run.spotify
  const content = {
    playlists: fakeSpotify.destinationPlaylists(),
    libraryUris: fakeSpotify.destinationLibraryUris(),
  }
  return { outcome, content, requestCount: run.interruptionPoint.requestCount() }
}

function differenceText(expectedContent: DestinationContent, state: FinalState): string | null {
  return state.outcome.status === 'finished'
    ? destinationDifference(expectedContent, state.content)
    : outcomeLines(state.outcome).join(', ')
}

async function differenceLinesAt(
  number: number,
  options: RunOptions,
  expectedContent: DestinationContent,
): Promise<readonly string[]> {
  const lines: string[] = []
  for (const mode of MODES) {
    const state = await finalState(options, { selector: { kind: 'any', number }, mode })
    const difference = differenceText(expectedContent, state)
    if (difference !== null) {
      lines.push(`Request ${number}, ${mode}: ${difference}`)
    }
  }
  return lines
}

export async function interruptEverywhereReport(commandLine: readonly string[]): Promise<string> {
  const { values: storageValues } = parseArgs({ args: [...commandLine], options: STORAGE_OPTIONS })
  const { values } = parseArgs({ args: [], options: RUN_OPTIONS })
  const options = runOptions({ ...values, ...storageValues })
  const { content: expectedContent, requestCount } = await finalState(options)
  const differenceLines: string[] = []
  for (let number = 1; number <= requestCount; number += 1) {
    differenceLines.push(...(await differenceLinesAt(number, options, expectedContent)))
  }
  const runCount = requestCount * MODES.length
  const result =
    differenceLines.length === 0
      ? `all ${runCount} runs equal the uninterrupted run`
      : `${differenceLines.length} of ${runCount} runs differ from the uninterrupted run`
  const summaryLine = `${requestCount} requests × ${MODES.length} modes: ${result}`
  return [...differenceLines, summaryLine].join('\n')
}
