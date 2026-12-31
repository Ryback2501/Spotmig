import { parseArgs } from 'node:util'

import { migrationPlan } from '../../src/engine/migration-plan.ts'
import { closingLines } from './closing-lines.ts'
import { planLines } from './plan-report.ts'
import { RUN_OPTIONS, runOptions } from './run-options.ts'
import { selectionFrom } from './selection-option.ts'
import { SimulatedJob } from './simulated-job.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { simulatedRun } from './simulated-run.ts'

export async function planReport(commandLine: readonly string[]): Promise<string> {
  const { values } = parseArgs({
    args: [...commandLine],
    options: { ...RUN_OPTIONS, select: { type: 'string', default: 'all' } },
  })
  const lines: string[] = []
  const run = simulatedRun(runOptions(values), (line) => lines.push(line))
  const simulatedSnapshot = new SimulatedSnapshot(new SimulatedJob(run), run.progressListener)
  const outcome = await simulatedSnapshot.take()
  if (outcome.status !== 'finished') {
    return [...lines, ...(await closingLines(outcome, run))].join('\n')
  }
  const snapshot = await simulatedSnapshot.result()
  const plan = migrationPlan(snapshot, selectionFrom(values.select, snapshot.playlists))
  return [...lines, ...planLines(plan), ...(await closingLines(outcome, run))].join('\n')
}
