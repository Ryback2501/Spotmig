import { writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

import { format } from 'prettier'

import { SCHEMA_VERSION } from '../../src/storage/stored-records.ts'
import { DemoJob } from './demo-job.ts'
import { SimulatedInterruption } from './interruption-point.ts'
import { selectorFrom } from './request-selector.ts'
import { type SavedJob, savedJobPath } from './saved-job.ts'
import { SimulatedDatabase } from './simulated-database.ts'
import { storedTypeByRecordName } from './stored-types.ts'

const INTERRUPTED_REQUEST = 'add:"Road trip":2'

async function migrateUntilInterrupted(demoJob: DemoJob): Promise<void> {
  await demoJob.takeSnapshot()
  await demoJob.migrate('liked')
  try {
    await demoJob.migrate('all')
  } catch (error) {
    if (error instanceof SimulatedInterruption) {
      return
    }
    throw error
  }
  throw new Error(`the migration ended before ${INTERRUPTED_REQUEST}`)
}

export async function interruptedJob(): Promise<SavedJob> {
  const simulatedDatabase = await SimulatedDatabase.open()
  const demoJob = await DemoJob.open(simulatedDatabase.jobDatabase, {
    selector: selectorFrom(INTERRUPTED_REQUEST, 'the saved job'),
    mode: 'applied without a response',
  })
  await migrateUntilInterrupted(demoJob)
  return {
    typeByRecordName: storedTypeByRecordName(),
    records: await simulatedDatabase.records(),
  }
}

export async function saveInterruptedJobReport(commandLine: readonly string[]): Promise<string> {
  parseArgs({ args: [...commandLine], options: {} })
  const path = savedJobPath(SCHEMA_VERSION)
  const job = await interruptedJob()
  await writeFile(path, await format(JSON.stringify(job), { parser: 'json', printWidth: 100 }))
  return `Version ${SCHEMA_VERSION}: ${job.records.length} records saved to ${path}`
}
