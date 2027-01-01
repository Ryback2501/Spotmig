import { expect, it } from 'vitest'

import { JobLock } from '../src/browser/job-lock.ts'
import { DATABASE_NAME, DEMO_DATABASE_NAME } from '../src/storage/job-database.ts'
import { TestLocks } from './test-locks.ts'

function recordedTab(): {
  readonly states: string[]
  readonly jobTab: Parameters<JobLock['take']>[0]
} {
  const states: string[] = []
  const jobTab = {
    useJob: () => states.push('uses the job'),
    showBusy: () => states.push('busy'),
    offerJob: () => states.push('offers the job'),
  }
  return { states, jobTab }
}

it('uses the job at once when no other tab has it', async () => {
  const { states, jobTab } = recordedTab()

  await new JobLock(new TestLocks(), DATABASE_NAME).take(jobTab)

  expect(states).toEqual(['uses the job'])
})

it('is busy while another tab has the job, and offers it when that tab is closed', async () => {
  const locks = new TestLocks()
  await new JobLock(locks, DATABASE_NAME).take(recordedTab().jobTab)
  const { states, jobTab } = recordedTab()

  const taking = new JobLock(locks, DATABASE_NAME).take(jobTab)
  await locks.settled()
  expect(states).toEqual(['busy'])
  locks.closeFirstTab()
  await taking

  expect(states).toEqual(['busy', 'offers the job'])
})

it('offers the job to one waiting tab only', async () => {
  const locks = new TestLocks()
  await new JobLock(locks, DATABASE_NAME).take(recordedTab().jobTab)
  const second = recordedTab()
  const third = recordedTab()
  const secondTaking = new JobLock(locks, DATABASE_NAME).take(second.jobTab)
  void new JobLock(locks, DATABASE_NAME).take(third.jobTab)
  await locks.settled()

  locks.closeFirstTab()
  await secondTaking
  await locks.settled()

  expect(second.states).toEqual(['busy', 'offers the job'])
  expect(third.states).toEqual(['busy'])
})

it('does not let the demo and a real job block each other', async () => {
  const locks = new TestLocks()
  await new JobLock(locks, DATABASE_NAME).take(recordedTab().jobTab)
  const { states, jobTab } = recordedTab()

  await new JobLock(locks, DEMO_DATABASE_NAME).take(jobTab)

  expect(states).toEqual(['uses the job'])
})

it('uses the job in every tab when the browser has no locks', async () => {
  const { states, jobTab } = recordedTab()

  await new JobLock(null, DATABASE_NAME).take(jobTab)
  await new JobLock(null, DATABASE_NAME).take(jobTab)

  expect(states).toEqual(['uses the job', 'uses the job'])
})

it('fails when the browser refuses to give a lock', async () => {
  const refusingLocks = { request: () => Promise.reject(new Error('locks are refused')) }

  const taking = new JobLock(refusingLocks, DATABASE_NAME).take(recordedTab().jobTab)

  await expect(taking).rejects.toThrow('locks are refused')
})
