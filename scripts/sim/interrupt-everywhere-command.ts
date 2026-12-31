import { parseArgs } from 'node:util'

import { migrationPlan } from '../../src/engine/migration-plan.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import { type DestinationContent, destinationDifference } from './destination-difference.ts'
import type { Interruption, InterruptionMoment } from './interruption-point.ts'
import { outcomeLines } from './outcome-lines.ts'
import { RUN_OPTIONS, runOptions } from './run-options.ts'
import { selectionFrom } from './selection-option.ts'
import { SimulatedJob } from './simulated-job.ts'
import { SimulatedMigration } from './simulated-migration.ts'
import { type SimulatedRun, simulatedRun } from './simulated-run.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'

const MOMENTS: readonly InterruptionMoment[] = ['not applied', 'applied without a response']

interface FinalState {
  readonly outcome: JobOutcome
  readonly content: DestinationContent
  readonly requestCount: number
}

async function migrateEverything(run: SimulatedRun): Promise<JobOutcome> {
  const simulatedJob = new SimulatedJob(run)
  const simulatedSnapshot = new SimulatedSnapshot(simulatedJob)
  const snapshotOutcome = await simulatedSnapshot.take()
  if (snapshotOutcome.status !== 'finished') {
    return snapshotOutcome
  }
  const snapshot = await simulatedSnapshot.result()
  const job = migrationPlan(snapshot, selectionFrom('all', snapshot.playlists))
  return new SimulatedMigration(run, simulatedJob, { likedOrder: 'fast' }).run([job])
}

async function finalState(interruption?: Interruption): Promise<FinalState> {
  const { values } = parseArgs({ args: [], options: RUN_OPTIONS })
  const run = simulatedRun(runOptions(values), () => undefined, { interruption })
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

export async function interruptEverywhereReport(): Promise<string> {
  const { content: expectedContent, requestCount } = await finalState()
  const mismatchLines: string[] = []
  for (let number = 1; number <= requestCount; number += 1) {
    for (const moment of MOMENTS) {
      const state = await finalState({ selector: { kind: 'any', number }, moment })
      const difference = differenceText(expectedContent, state)
      if (difference !== null) {
        mismatchLines.push(`Request ${number}, ${moment}: ${difference}`)
      }
    }
  }
  const runCount = requestCount * MOMENTS.length
  const result =
    mismatchLines.length === 0
      ? `all ${runCount} runs equal the uninterrupted run`
      : `${mismatchLines.length} of ${runCount} runs differ from the uninterrupted run`
  return [...mismatchLines, `${requestCount} requests × ${MOMENTS.length} modes: ${result}`].join(
    '\n',
  )
}
