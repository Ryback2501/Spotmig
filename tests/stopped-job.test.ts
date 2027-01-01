import { describe, expect, it, vi } from 'vitest'

import type { JobPause } from '../src/engine/job-pause.ts'
import { StoppedJob } from '../src/engine/stopped-job.ts'
import { type HttpResponse, NetworkError } from '../src/spotify/http-client.ts'
import type { AccountTokens } from '../src/spotify/token-storage.ts'
import { connectedDemo } from './reviewed-demo.ts'

const DEMO_SOURCE = {
  accountIds: { accountId: 'demo-source-account', userId: 'source' },
  displayName: 'Demo Source',
}
const DEMO_DESTINATION = {
  accountIds: { accountId: 'demo-destination-account', userId: 'destination' },
  displayName: 'Demo Destination',
}
const DEMO_OTHER = {
  accountIds: { accountId: 'demo-other-account', userId: 'other' },
  displayName: 'Demo Other',
}
const DESTINATION_NEEDED: JobPause = { state: 'sign-in-needed', roles: ['DESTINATION'] }
const BOTH_NEEDED: JobPause = { state: 'sign-in-needed', roles: ['SOURCE', 'DESTINATION'] }
const OTHER_TOKENS: AccountTokens = {
  accessToken: 'other',
  expiresAt: 0,
  refreshToken: 'other',
  ...DEMO_OTHER,
}

async function stoppedDemo(pause: JobPause | null) {
  const {
    accountConnections,
    clock,
    demoSpotify,
    singleTryReaderByRole,
    storedDemo,
    tokenStorageByRole,
  } = await connectedDemo()
  const { jobStorage } = storedDemo
  await jobStorage.saveAccountProfileByRole({ SOURCE: DEMO_SOURCE, DESTINATION: DEMO_DESTINATION })
  if (pause !== null) {
    await jobStorage.savePause(pause)
  }
  const stoppedJob = new StoppedJob(jobStorage, singleTryReaderByRole, clock)
  return { accountConnections, clock, demoSpotify, jobStorage, stoppedJob, tokenStorageByRole }
}

describe('StoppedJob when a sign-in is missing', () => {
  it('names both accounts after the tab was closed in the middle of a run', async () => {
    const { stoppedJob, tokenStorageByRole } = await stoppedDemo(null)
    await tokenStorageByRole.SOURCE.deleteTokens()
    await tokenStorageByRole.DESTINATION.deleteTokens()

    expect(await stoppedJob.checkAndStore(null)).toEqual({
      pause: BOTH_NEEDED,
      notices: [],
      goesOn: false,
    })
  })

  it('names the missing account of a job with another pause, and keeps that pause', async () => {
    const { jobStorage, stoppedJob, tokenStorageByRole } = await stoppedDemo({ state: 'paused' })
    await tokenStorageByRole.DESTINATION.deleteTokens()

    expect(await stoppedJob.checkAndStore(null)).toMatchObject({ pause: DESTINATION_NEEDED })

    expect(await jobStorage.pause()).toEqual({ state: 'paused' })
  })
})

describe('StoppedJob after a sign-in', () => {
  it('goes on by itself when only that one was missing in the middle of a run', async () => {
    const { accountConnections, stoppedJob } = await stoppedDemo(DESTINATION_NEEDED)
    await accountConnections.signInAgain('DESTINATION')

    expect(await stoppedJob.checkAndStore('signed-in')).toEqual({
      pause: { state: 'paused' },
      notices: [],
      goesOn: true,
    })
  })

  it.each<[string, JobPause | null]>([
    ['was paused by the user', { state: 'paused' }],
    ['was stopped with its tab', null],
    ['needed both accounts', BOTH_NEEDED],
  ])('waits for Resume when the job %s', async (_name, pause) => {
    const { accountConnections, stoppedJob } = await stoppedDemo(pause)
    await accountConnections.signInAgain('DESTINATION')

    expect(await stoppedJob.checkAndStore('signed-in')).toEqual({
      pause: { state: 'paused' },
      notices: [],
      goesOn: false,
    })
  })

  it('waits for Resume when the tab was closed before the one sign-in', async () => {
    const { accountConnections, stoppedJob, tokenStorageByRole } =
      await stoppedDemo(DESTINATION_NEEDED)
    await tokenStorageByRole.SOURCE.deleteTokens()
    await tokenStorageByRole.DESTINATION.deleteTokens()
    await stoppedJob.checkAndStore(null)
    await accountConnections.signInAgain('SOURCE')
    expect(await stoppedJob.checkAndStore('signed-in')).toMatchObject({ pause: DESTINATION_NEEDED })
    await accountConnections.signInAgain('DESTINATION')

    expect(await stoppedJob.checkAndStore('signed-in')).toMatchObject({
      pause: { state: 'paused' },
      goesOn: false,
    })
  })

  it('does not wait out a rate limit before the job is shown', async () => {
    const { accountConnections, demoSpotify, jobStorage, stoppedJob } =
      await stoppedDemo(DESTINATION_NEEDED)
    await accountConnections.signInAgain('DESTINATION')
    await jobStorage.saveWait({ end: 1_200_000, reason: 'rate-limit' })
    const send = vi.spyOn(demoSpotify.httpClient, 'send')

    expect(await stoppedJob.checkAndStore('signed-in')).toEqual({
      pause: { state: 'paused' },
      notices: [],
      goesOn: true,
    })

    expect(send).not.toHaveBeenCalled()
  })

  it('waits for Resume when the page is only opened again', async () => {
    const { stoppedJob } = await stoppedDemo(DESTINATION_NEEDED)

    expect(await stoppedJob.checkAndStore(null)).toMatchObject({
      pause: { state: 'paused' },
      goesOn: false,
    })
  })
})

describe('StoppedJob after a sign-in that did not work', () => {
  it('refuses another account with both names, and asks for the sign-in again', async () => {
    const { jobStorage, stoppedJob, tokenStorageByRole } = await stoppedDemo(DESTINATION_NEEDED)
    await tokenStorageByRole.DESTINATION.saveTokens(OTHER_TOKENS)

    expect(await stoppedJob.checkAndStore('signed-in')).toEqual({
      pause: DESTINATION_NEEDED,
      notices: [
        {
          reason: 'different-account',
          role: 'DESTINATION',
          jobAccount: DEMO_DESTINATION,
          usedAccount: DEMO_OTHER,
        },
      ],
      goesOn: false,
    })

    expect(await tokenStorageByRole.DESTINATION.tokens()).toBeNull()
    expect(await jobStorage.accountProfileByRole()).toMatchObject({ DESTINATION: DEMO_DESTINATION })
  })

  it('refuses both accounts when neither is the one of the job', async () => {
    const { stoppedJob, tokenStorageByRole } = await stoppedDemo(null)
    await tokenStorageByRole.SOURCE.saveTokens(OTHER_TOKENS)
    await tokenStorageByRole.DESTINATION.saveTokens(OTHER_TOKENS)

    expect(await stoppedJob.checkAndStore(null)).toMatchObject({
      pause: BOTH_NEEDED,
      notices: [{ role: 'SOURCE' }, { role: 'DESTINATION' }],
    })
  })

  it('explains a refused permission, and still asks for the sign-in', async () => {
    const { stoppedJob, tokenStorageByRole } = await stoppedDemo(DESTINATION_NEEDED)
    await tokenStorageByRole.DESTINATION.deleteTokens()

    expect(await stoppedJob.checkAndStore('permission-refused')).toEqual({
      pause: DESTINATION_NEEDED,
      notices: [{ reason: 'permission-refused' }],
      goesOn: false,
    })
  })

  it.each<[string, () => Promise<HttpResponse>]>([
    ['a network error', () => Promise.reject(new NetworkError('offline'))],
    ['a rate limit', () => Promise.resolve({ status: 429, body: {}, retryAfter: '3600' })],
    ['a token that no longer works', () => Promise.resolve({ status: 401, body: {} })],
  ])('asks only once after %s, and leaves the comparison to the job', async (_name, answer) => {
    const { accountConnections, demoSpotify, stoppedJob, tokenStorageByRole } =
      await stoppedDemo(DESTINATION_NEEDED)
    await accountConnections.signInAgain('DESTINATION')
    const send = vi.spyOn(demoSpotify.httpClient, 'send').mockImplementation(answer)

    expect(await stoppedJob.checkAndStore('signed-in')).toEqual({
      pause: { state: 'paused' },
      notices: [],
      goesOn: true,
    })

    expect(send).toHaveBeenCalledTimes(1)
    expect(await tokenStorageByRole.DESTINATION.tokens()).not.toBeNull()
  })

  it('keeps the waiting time of a rate limit, and does not ask about the other account', async () => {
    const { accountConnections, clock, demoSpotify, jobStorage, stoppedJob } =
      await stoppedDemo(BOTH_NEEDED)
    await accountConnections.signInAgain('SOURCE')
    await accountConnections.signInAgain('DESTINATION')
    const send = vi
      .spyOn(demoSpotify.httpClient, 'send')
      .mockResolvedValue({ status: 429, body: {}, retryAfter: '3600' })
    const startTime = clock.now()

    await stoppedJob.checkAndStore('signed-in')

    expect(send).toHaveBeenCalledTimes(1)
    const wait = await jobStorage.wait()
    expect(wait).toMatchObject({ reason: 'rate-limit' })
    expect(wait?.end).toBeGreaterThanOrEqual(startTime + 3_600_000)
  })

  it('does not ask Spotify before the time at which the job can go on', async () => {
    const pause: JobPause = { state: 'quota-exhausted', notBefore: 1_200_000 }
    const { accountConnections, demoSpotify, stoppedJob } = await stoppedDemo(pause)
    await accountConnections.signInAgain('DESTINATION')
    const send = vi.spyOn(demoSpotify.httpClient, 'send')

    expect(await stoppedJob.checkAndStore('signed-in')).toEqual({
      pause,
      notices: [],
      goesOn: false,
    })

    expect(send).not.toHaveBeenCalled()
  })

  it('stores nothing when no other sign-in went missing', async () => {
    const { jobStorage, stoppedJob } = await stoppedDemo(DESTINATION_NEEDED)
    const savePause = vi.spyOn(jobStorage, 'savePause')

    await stoppedJob.checkAndStore(null)

    expect(savePause).not.toHaveBeenCalled()
  })

  it('says that the app of the user does not allow the account', async () => {
    const { accountConnections, demoSpotify, stoppedJob } = await stoppedDemo(DESTINATION_NEEDED)
    await accountConnections.signInAgain('DESTINATION')
    vi.spyOn(demoSpotify.httpClient, 'send').mockResolvedValue({ status: 403, body: {} })

    expect(await stoppedJob.checkAndStore('signed-in')).toEqual({
      pause: DESTINATION_NEEDED,
      notices: [{ reason: 'account-not-allowed' }],
      goesOn: false,
    })
  })
})
