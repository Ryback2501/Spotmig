import { parseArgs } from 'node:util'

import { migrationPlan } from '../../src/engine/migration-plan.ts'
import { MemoryJobStorage } from '../../src/storage/memory-job-storage.ts'
import { ERROR_OPTIONS, errorOptions } from './error-options.ts'
import { outcomeLines } from './outcome-lines.ts'
import { planLines } from './plan-report.ts'
import { READING_OPTIONS, readingOptions } from './reading-options.ts'
import { selectionFrom } from './selection-option.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { type Print, simulatedSpotify } from './simulated-spotify.ts'

export async function planReport(commandLine: readonly string[]): Promise<string> {
  const { values } = parseArgs({
    args: [...commandLine],
    options: { ...READING_OPTIONS, ...ERROR_OPTIONS, select: { type: 'string', default: 'all' } },
  })
  const lines: string[] = []
  const print: Print = (line) => lines.push(line)
  const spotify = simulatedSpotify(readingOptions(values), errorOptions(values), print)
  const simulatedRun = { spotify, jobStorage: new MemoryJobStorage(), print }
  const simulatedSnapshot = new SimulatedSnapshot(simulatedRun)
  const outcome = await simulatedSnapshot.take()
  if (outcome.status !== 'finished') {
    return [...lines, ...outcomeLines(outcome)].join('\n')
  }
  const snapshot = await simulatedSnapshot.result()
  const plan = migrationPlan(snapshot, selectionFrom(values.select, snapshot.playlists))
  return [...lines, ...planLines(plan)].join('\n')
}
