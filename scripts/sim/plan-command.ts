import { parseArgs } from 'node:util'

import { migrationPlan } from '../../src/engine/migration-plan.ts'
import { planLines } from './plan-report.ts'
import { READING_OPTIONS, readingOptions } from './reading-options.ts'
import { selectionFrom } from './selection-option.ts'
import { simulatedSnapshot } from './simulated-snapshot.ts'

export async function planReport(commandLine: readonly string[]): Promise<string> {
  const { values } = parseArgs({
    args: [...commandLine],
    options: { ...READING_OPTIONS, select: { type: 'string', default: 'all' } },
  })
  const lines: string[] = []
  const snapshot = await simulatedSnapshot(readingOptions(values), (line) => lines.push(line))
  const plan = migrationPlan(snapshot, selectionFrom(values.select, snapshot.playlists))
  return [...lines, ...planLines(plan)].join('\n')
}
