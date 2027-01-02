import { afterEach, describe, expect, it, vi } from 'vitest'

import { storedRecords } from '../scripts/sim/raw-records.ts'
import { resumedJobText, uninterruptedContent } from '../scripts/sim/resume-older-jobs-command.ts'
import { interruptedJob } from '../scripts/sim/save-interrupted-job-command.ts'
import { type SavedJob, savedJob } from '../scripts/sim/saved-job.ts'
import { SimulatedDatabase } from '../scripts/sim/simulated-database.ts'
import { JobDatabase } from '../src/storage/job-database.ts'
import { linesOf } from './printed-lines.ts'

const ROAD_TRIP_PROGRESS_KEY = 'spotmig:addition-progress:road-trip'

function withConfirmedCount(
  { typeByRecordName, records }: SavedJob,
  confirmedCount: number,
): SavedJob {
  const changedRecords = records.map(({ key, record }) =>
    key === ROAD_TRIP_PROGRESS_KEY
      ? { key, record: { ...record, value: { ...Object(record.value), confirmedCount } } }
      : { key, record },
  )
  return { typeByRecordName, records: changedRecords }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('sim resume-older-jobs', () => {
  it('finishes the saved job of each version as an uninterrupted run does', async () => {
    expect(await linesOf('resume-older-jobs')).toEqual(['Version 1: equals the uninterrupted run'])
  })

  it('refuses an option', async () => {
    await expect(linesOf('resume-older-jobs', '--store', 'memory')).rejects.toThrow('--store')
  })

  it('opens the database again once the older records are in it', async () => {
    const open = JobDatabase.open.bind(JobDatabase)
    const recordCounts: number[] = []
    vi.spyOn(JobDatabase, 'open').mockImplementation(async (environment, databaseName) => {
      const jobDatabase = await open(environment, databaseName)
      recordCounts.push((await storedRecords(environment)).length)
      return jobDatabase
    })

    await SimulatedDatabase.openWith((await savedJob(1)).records)

    expect(recordCounts).toEqual([0, 48])
  })

  it('shows the first difference when a saved position is wrong', async () => {
    const changedJob = withConfirmedCount(await savedJob(1), 200)

    expect(await resumedJobText(changedJob, await uninterruptedContent())).toBe(
      'differs from the uninterrupted run: expected spotify:track:demo202, ' +
        'found spotify:track:demo100. State: waiting-for-choice (Road trip)',
    )
  })

  it('shows where a playlist ends too early', async () => {
    const changedJob = withConfirmedCount(await savedJob(1), 50)

    expect(await resumedJobText(changedJob, await uninterruptedContent())).toBe(
      'differs from the uninterrupted run: expected spotify:track:demo202, ' +
        'found the end of "Road trip". State: waiting-for-choice (Road trip)',
    )
  })
})

describe('sim save-interrupted-job', () => {
  it('refuses an option before it writes anything', async () => {
    await expect(linesOf('save-interrupted-job', '--version', '2')).rejects.toThrow('--version')
  })

  it('stops in the middle of a playlist, after a batch that Spotify had applied', async () => {
    const { records } = await interruptedJob()

    expect(records.find(({ key }) => key === ROAD_TRIP_PROGRESS_KEY)).toMatchObject({
      record: { schemaVersion: 1, value: { confirmedCount: 100, pendingUris: { length: 100 } } },
    })
    expect(records.filter(({ key }) => String(key).includes('demo-write'))).not.toEqual([])
  })

  it('can be resumed', async () => {
    expect(await resumedJobText(await interruptedJob(), await uninterruptedContent())).toBe(
      'equals the uninterrupted run',
    )
  })
})
