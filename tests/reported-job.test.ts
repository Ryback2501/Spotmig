import { expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import type { JobState } from '../src/engine/job-state.ts'
import { PausableJob } from '../src/engine/pausable-job.ts'
import { rateLimitListener, ReportedJob } from '../src/engine/reported-job.ts'
import { NetworkError } from '../src/spotify/http-client.ts'
import type { Role } from '../src/spotify/spotify-request.ts'
import { UserPause } from '../src/spotify/user-pause.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { type AccountOutcome, jobAccountsParts, SOURCE_IDS } from './account-parts.ts'

function preparedJob(outcomeByRole: Partial<Record<Role, AccountOutcome>> = {}) {
  const states: JobState[] = []
  const progress = {
    report: (state: JobState) => {
      states.push(state)
      return Promise.resolve()
    },
  }
  const jobStorage = new MemoryJobStorage()
  const { jobAccounts } = jobAccountsParts(outcomeByRole, jobStorage)
  const pausableJob = new PausableJob({
    jobStorage,
    clock: new SimulatedClock(),
    jobAccounts,
    userPause: new UserPause(),
  })
  return { job: new ReportedJob(pausableJob, progress), jobStorage, progress, states }
}

it('reports that the job runs, and that it finished', async () => {
  const { job, states } = preparedJob()

  const outcome = await job.run(() => {
    expect(states).toEqual([{ state: 'running' }])
    return Promise.resolve()
  })

  expect(outcome).toEqual({ status: 'finished' })
  expect(states).toEqual([{ state: 'running' }, { state: 'finished' }])
})

it('reports why the job paused', async () => {
  const { job, states } = preparedJob()

  await job.run(() => Promise.reject(new NetworkError('network down')))

  expect(states).toEqual([{ state: 'running' }, { state: 'paused-connection' }])
})

it('reports nothing about a job that may not start', async () => {
  const sameAccount = preparedJob({ DESTINATION: SOURCE_IDS })
  const tooEarly = preparedJob()
  await tooEarly.jobStorage.savePause({ state: 'quota-exhausted', notBefore: 5000 })

  await sameAccount.job.run(() => Promise.resolve())
  await tooEarly.job.run(() => Promise.resolve())

  expect(sameAccount.states).toEqual([])
  expect(tooEarly.states).toEqual([])
})

it('reports a rate limit while it lasts', async () => {
  const { progress, states } = preparedJob()
  const listener = rateLimitListener(progress)

  await listener.rateLimitStarted(32_500)
  await listener.rateLimitEnded()

  expect(states).toEqual([{ state: 'waiting-rate-limit', until: 32_500 }, { state: 'running' }])
})
