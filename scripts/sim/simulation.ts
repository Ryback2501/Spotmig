import { forbiddenReport } from './forbidden-command.ts'
import { interruptEverywhereReport } from './interrupt-everywhere-command.ts'
import { migrateReport } from './migrate-command.ts'
import { planReport } from './plan-command.ts'
import { refreshRaceReport } from './refresh-race-command.ts'
import { resumeOlderJobsReport } from './resume-older-jobs-command.ts'
import { saveInterruptedJobReport } from './save-interrupted-job-command.ts'
import { snapshotReport } from './snapshot-command.ts'

type Command = (commandLine: readonly string[]) => Promise<string>

const COMMANDS: ReadonlyMap<string, Command> = new Map<string, Command>([
  ['snapshot', snapshotReport],
  ['plan', planReport],
  ['migrate', migrateReport],
  ['interrupt-everywhere', interruptEverywhereReport],
  ['forbidden', forbiddenReport],
  ['refresh-race', refreshRaceReport],
  ['resume-older-jobs', resumeOlderJobsReport],
  ['save-interrupted-job', saveInterruptedJobReport],
])

export async function simulationReport(commandLine: readonly string[]): Promise<string> {
  const [name = '', ...options] = commandLine
  const command = COMMANDS.get(name)
  if (command === undefined) {
    const names = [...COMMANDS.keys()].join(', ')
    throw new Error(`usage: npm run sim -- <command> [options], where <command> is one of ${names}`)
  }
  return command(options)
}
