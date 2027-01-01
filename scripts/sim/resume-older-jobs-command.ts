import { parseArgs } from 'node:util'

import { SCHEMA_VERSION } from '../../src/storage/stored-records.ts'
import { DemoJob } from './demo-job.ts'
import { type DestinationContent, destinationDifference } from './destination-difference.ts'
import { outcomeLines } from './outcome-lines.ts'
import { type SavedJob, savedJob } from './saved-job.ts'
import { SimulatedDatabase } from './simulated-database.ts'

const VERSIONS = Array.from({ length: SCHEMA_VERSION }, (_, index) => index + 1)

export async function uninterruptedContent(): Promise<DestinationContent> {
  const { jobDatabase } = await SimulatedDatabase.open()
  const demoJob = await DemoJob.open(jobDatabase)
  await demoJob.takeSnapshot()
  await demoJob.migrate('all')
  return demoJob.destinationContent()
}

export async function resumedJobText(
  { records }: SavedJob,
  expectedContent: DestinationContent,
): Promise<string> {
  const simulatedDatabase = await SimulatedDatabase.open()
  await simulatedDatabase.saveRecords(records)
  const demoJob = await DemoJob.open(simulatedDatabase.jobDatabase)
  const outcome = await demoJob.resume()
  const difference = destinationDifference(expectedContent, await demoJob.destinationContent())
  const problems = [...(difference === null ? [] : [difference]), ...outcomeLines(outcome)]
  return problems.length === 0
    ? 'equals the uninterrupted run'
    : `differs from the uninterrupted run: ${problems.join('. ')}`
}

async function versionLine(version: number, expectedContent: DestinationContent): Promise<string> {
  try {
    return `Version ${version}: ${await resumedJobText(await savedJob(version), expectedContent)}`
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error)
    throw new Error(`version ${version}'s job could not be resumed: ${cause}`, { cause: error })
  }
}

export async function resumeOlderJobsReport(commandLine: readonly string[]): Promise<string> {
  parseArgs({ args: [...commandLine], options: {} })
  const expectedContent = await uninterruptedContent()
  const lines = await Promise.all(VERSIONS.map((version) => versionLine(version, expectedContent)))
  return lines.join('\n')
}
