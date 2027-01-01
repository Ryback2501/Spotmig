import { describe, expect, it, vi } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { ChoiceNeededError } from '../src/engine/edited-playlists.ts'
import { PausableJob } from '../src/engine/pausable-job.ts'
import { StorageError } from '../src/engine/storage-error.ts'
import { DestinationClient } from '../src/spotify/destination-client.ts'
import { type HttpResponse, NetworkError } from '../src/spotify/http-client.ts'
import type { RequestOutcome } from '../src/spotify/request-retries.ts'
import { SignInNeededError } from '../src/spotify/signed-in-account.ts'
import { SourceClient } from '../src/spotify/source-client.ts'
import { type Role, SpotifyRequestError } from '../src/spotify/spotify-request.ts'
import { TokenRefreshError } from '../src/spotify/token-refresh.ts'
import { PausedByUserError, UserPause } from '../src/spotify/user-pause.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import {
  type AccountOutcome,
  DESTINATION_IDS,
  OTHER_IDS,
  jobAccountsParts,
  SOURCE_IDS,
} from './account-parts.ts'
import { withToken } from './with-token.ts'

const RATE_LIMIT: HttpResponse = { status: 429, body: { error: { status: 429 } } }
const QUOTA_EXHAUSTED: HttpResponse = {
  status: 429,
  body: { error: { status: 429, reason: 'QUOTA_EXCEEDED' } },
}

function preparedJob(
  outcomeByRole: Partial<Record<Role, AccountOutcome>> = {},
  jobStorage = new MemoryJobStorage(),
) {
  const clock = new SimulatedClock()
  const { jobAccounts, ...parts } = jobAccountsParts(outcomeByRole, jobStorage)
  const userPause = new UserPause()
  const job = new PausableJob({ jobStorage, clock, jobAccounts, userPause })
  return { ...parts, clock, job }
}

function readAnswered(response: HttpResponse): () => Promise<void> {
  const sourceClient = new SourceClient(
    withToken({ send: () => Promise.resolve(response) }, 'source-token'),
  )
  return async () => {
    await sourceClient.send({ method: 'GET', path: '/me' })
  }
}

function writeAnswered(response: HttpResponse): () => Promise<void> {
  const httpClient = { send: () => Promise.resolve(response) }
  const destinationClient = new DestinationClient(withToken(httpClient, 'destination-token'))
  return async () => {
    await destinationClient.send({ method: 'PUT', path: '/me/library' })
  }
}

function refreshFailed(outcome: RequestOutcome): () => Promise<void> {
  return () => Promise.reject(new TokenRefreshError('refreshing failed', outcome))
}

describe('PausableJob runs', () => {
  it('refuses a job that a newer version saved, before it asks who the accounts are', async () => {
    const jobStorage = new MemoryJobStorage()
    vi.spyOn(jobStorage, 'isSavedByNewerVersion').mockResolvedValue(true)
    const { askedRoles, job } = preparedJob({}, jobStorage)
    const work = vi.fn(() => Promise.resolve())

    expect(await job.run(work)).toEqual({ status: 'version-refused' })

    expect(work).not.toHaveBeenCalled()
    expect(askedRoles).toEqual([])
  })

  it('finishes when the work does, and stores no pause', async () => {
    const { jobStorage, job } = preparedJob()
    const work = vi.fn(() => Promise.resolve())

    expect(await job.run(work)).toEqual({ status: 'finished' })

    expect(work).toHaveBeenCalledOnce()
    expect(await jobStorage.pause()).toBeNull()
  })

  it.each([
    ['a rate limit', readAnswered(RATE_LIMIT), { state: 'paused-rate-limit', notBefore: null }],
    [
      'a rate limit with a time',
      writeAnswered({ ...RATE_LIMIT, retryAfter: '600' }),
      { state: 'paused-rate-limit', notBefore: 600_200 },
    ],
    [
      'a 429 with another reason',
      readAnswered({ status: 429, body: { error: { reason: 'SLOW_DOWN' } } }),
      { state: 'paused-rate-limit', notBefore: null },
    ],
    [
      'a 429 whose body is not an object',
      readAnswered({ status: 429, body: 'Too many requests' }),
      { state: 'paused-rate-limit', notBefore: null },
    ],
    ['a pause by the user', () => Promise.reject(new PausedByUserError()), { state: 'paused' }],
    [
      'an edited playlist',
      () => Promise.reject(new ChoiceNeededError('Road trip')),
      { state: 'waiting-for-choice', playlistName: 'Road trip' },
    ],
    [
      'an exhausted quota',
      readAnswered(QUOTA_EXHAUSTED),
      { state: 'quota-exhausted', notBefore: null },
    ],
    [
      'an exhausted quota with a time',
      readAnswered({ ...QUOTA_EXHAUSTED, retryAfter: '7200' }),
      { state: 'quota-exhausted', notBefore: 7_200_200 },
    ],
    [
      'an exhausted quota with a time it cannot read',
      readAnswered({ ...QUOTA_EXHAUSTED, retryAfter: 'tomorrow' }),
      { state: 'quota-exhausted', notBefore: null },
    ],
    ['a 500', readAnswered({ status: 500, body: {} }), { state: 'paused-connection' }],
    ['a 503', readAnswered({ status: 503, body: {} }), { state: 'paused-connection' }],
    [
      'a network error',
      () => Promise.reject(new NetworkError('network down')),
      { state: 'paused-connection' },
    ],
    [
      'a 403 for SOURCE',
      readAnswered({ status: 403, body: {} }),
      { state: 'paused-forbidden', role: 'SOURCE' },
    ],
    [
      'a 403 for DESTINATION',
      writeAnswered({ status: 403, body: {} }),
      { state: 'paused-forbidden', role: 'DESTINATION' },
    ],
    ['a 400', writeAnswered({ status: 400, body: {} }), { state: 'paused-error', status: 400 }],
    [
      'a second 401 for SOURCE',
      readAnswered({ status: 401, body: {} }),
      { state: 'sign-in-needed', roles: ['SOURCE'] },
    ],
    [
      'a second 401 for DESTINATION',
      writeAnswered({ status: 401, body: {} }),
      { state: 'sign-in-needed', roles: ['DESTINATION'] },
    ],
    [
      'an account that has to sign in again',
      () => Promise.reject(new SignInNeededError('DESTINATION')),
      { state: 'sign-in-needed', roles: ['DESTINATION'] },
    ],
    [
      'a refresh with a network error',
      refreshFailed(new NetworkError('network down')),
      { state: 'paused-connection' },
    ],
    [
      'a refresh with a 503',
      refreshFailed({ status: 503, body: {} }),
      { state: 'paused-connection' },
    ],
    [
      'a refresh with a rate limit',
      refreshFailed({ ...RATE_LIMIT, retryAfter: '600' }),
      { state: 'paused-rate-limit', notBefore: 600_200 },
    ],
    [
      'a refresh with an exhausted quota',
      refreshFailed(QUOTA_EXHAUSTED),
      { state: 'quota-exhausted', notBefore: null },
    ],
    [
      'a refresh with a 400',
      refreshFailed({ status: 400, body: {} }),
      { state: 'paused-error', status: 400 },
    ],
    [
      'a refresh with a 401',
      refreshFailed({ status: 401, body: {} }),
      { state: 'paused-error', status: 401 },
    ],
    [
      'a refresh with a 403',
      refreshFailed({ status: 403, body: {} }),
      { state: 'paused-error', status: 403 },
    ],
  ])('pauses after %s, and stores why', async (_name, work, pause) => {
    const { clock, jobStorage, job } = preparedJob()
    await clock.sleep(200)

    expect(await job.run(work)).toEqual({ status: 'paused', pause })

    expect(await jobStorage.pause()).toEqual(pause)
  })

  it('lets any other error through, and stores no pause', async () => {
    const { jobStorage, job } = preparedJob()

    await expect(job.run(() => Promise.reject(new Error('a bug')))).rejects.toThrow('a bug')

    expect(await jobStorage.pause()).toBeNull()
  })
})

describe('PausableJob resumes', () => {
  it.each(['paused-rate-limit', 'quota-exhausted'] as const)(
    'refuses to run a %s job before its time, and keeps the pause',
    async (state) => {
      const { clock, jobStorage, job } = preparedJob()
      const pause = { state, notBefore: 1000 }
      await jobStorage.savePause(pause)
      await clock.sleep(999)
      const work = vi.fn(() => Promise.resolve())

      expect(await job.run(work)).toEqual({ status: 'refused', notBefore: 1000 })

      expect(work).not.toHaveBeenCalled()
      expect(await jobStorage.pause()).toEqual(pause)
    },
  )

  it('runs at that time, and forgets the pause before it starts', async () => {
    const { clock, jobStorage, job } = preparedJob()
    await jobStorage.savePause({ state: 'quota-exhausted', notBefore: 1000 })
    await clock.sleep(1000)
    const pausesDuringWork: unknown[] = []

    const outcome = await job.run(async () => {
      pausesDuringWork.push(await jobStorage.pause())
    })

    expect(outcome).toEqual({ status: 'finished' })
    expect(pausesDuringWork).toEqual([null])
  })

  it.each([
    { state: 'quota-exhausted', notBefore: null },
    { state: 'paused' },
    { state: 'paused-connection' },
    { state: 'paused-forbidden', role: 'SOURCE' },
    { state: 'paused-error', status: 400 },
  ] as const)('runs at once after $state without a time', async (pause) => {
    const { jobStorage, job } = preparedJob()
    await jobStorage.savePause(pause)

    expect(await job.run(() => Promise.resolve())).toEqual({ status: 'finished' })
  })
})

describe('PausableJob when the browser cannot keep data', () => {
  const STORAGE_ERROR = new StorageError(new Error('the disk is full'))

  it('pauses, and does not try to store the pause', async () => {
    const { jobStorage, job } = preparedJob()

    expect(await job.run(() => Promise.reject(STORAGE_ERROR))).toEqual({
      status: 'paused',
      pause: { state: 'paused-storage' },
    })

    expect(await jobStorage.pause()).toBeNull()
  })

  it('says so when it cannot store another pause', async () => {
    const { jobStorage, job } = preparedJob()
    vi.spyOn(jobStorage, 'savePause').mockRejectedValue(STORAGE_ERROR)

    expect(await job.run(() => Promise.reject(new PausedByUserError()))).toEqual({
      status: 'paused',
      pause: { state: 'paused-storage' },
    })
  })

  it('pauses again when it still cannot on Resume', async () => {
    const { jobStorage, job } = preparedJob()
    vi.spyOn(jobStorage, 'isSavedByNewerVersion').mockRejectedValueOnce(STORAGE_ERROR)
    const work = vi.fn(() => Promise.resolve())

    expect(await job.run(work)).toEqual({ status: 'paused', pause: { state: 'paused-storage' } })

    expect(work).not.toHaveBeenCalled()
    expect(await job.run(work)).toEqual({ status: 'finished' })
  })
})

describe('PausableJob when a sign-in is missing', () => {
  it('names every missing account, asks nothing, and keeps the pause of the user', async () => {
    const { askedRoles, job, jobStorage, tokenStorageByRole } = preparedJob()
    await jobStorage.savePause({ state: 'paused' })
    await tokenStorageByRole.SOURCE.deleteTokens()
    await tokenStorageByRole.DESTINATION.deleteTokens()
    const work = vi.fn(() => Promise.resolve())

    expect(await job.run(work)).toEqual({
      status: 'paused',
      pause: { state: 'sign-in-needed', roles: ['SOURCE', 'DESTINATION'] },
    })

    expect(work).not.toHaveBeenCalled()
    expect(askedRoles).toEqual([])
    expect(await jobStorage.pause()).toEqual({ state: 'paused' })
  })

  it('signs out an account that Spotify refuses, and keeps the other sign-in', async () => {
    const { job, tokenStorageByRole } = preparedJob()

    await job.run(writeAnswered({ status: 401, body: {} }))

    expect(await tokenStorageByRole.DESTINATION.tokens()).toBeNull()
    expect(await tokenStorageByRole.SOURCE.tokens()).not.toBeNull()
  })

  it('stores both accounts when the other one is missing too in the middle of the work', async () => {
    const { job, jobStorage, tokenStorageByRole } = preparedJob()
    const pause = { state: 'sign-in-needed', roles: ['SOURCE', 'DESTINATION'] }

    const outcome = await job.run(async () => {
      await tokenStorageByRole.SOURCE.deleteTokens()
      throw new SignInNeededError('DESTINATION')
    })

    expect(outcome).toEqual({ status: 'paused', pause })
    expect(await jobStorage.pause()).toEqual(pause)
  })
})

describe('PausableJob checks the accounts', () => {
  const FORBIDDEN_ERROR = new SpotifyRequestError('GET /me failed', 'DESTINATION', {
    status: 403,
    body: {},
  })

  it('before the work, and gives it their ids', async () => {
    const { askedRoles, job } = preparedJob()
    const work = vi.fn(() => Promise.resolve())

    await job.run(work)

    expect(askedRoles).toEqual(['SOURCE', 'DESTINATION'])
    expect(work).toHaveBeenCalledExactlyOnceWith({
      SOURCE: SOURCE_IDS,
      DESTINATION: DESTINATION_IDS,
    })
  })

  it('and does no work with the same account twice', async () => {
    const { job } = preparedJob({ DESTINATION: SOURCE_IDS })
    const work = vi.fn(() => Promise.resolve())

    expect(await job.run(work)).toEqual({
      status: 'accounts-refused',
      refusal: { reason: 'same-account', accountId: 'source-account' },
    })

    expect(work).not.toHaveBeenCalled()
  })

  it('and keeps the pause of a job that another account tries to resume', async () => {
    const { jobStorage, job } = preparedJob()
    await job.run(() => Promise.reject(new NetworkError('network down')))
    const { job: resumedJob } = preparedJob({ DESTINATION: OTHER_IDS }, jobStorage)
    const work = vi.fn(() => Promise.resolve())

    expect(await resumedJob.run(work)).toEqual({
      status: 'accounts-refused',
      refusal: {
        reason: 'different-account',
        role: 'DESTINATION',
        accountId: 'other-account',
        storedAccountId: 'destination-account',
      },
    })

    expect(work).not.toHaveBeenCalled()
    expect(await jobStorage.pause()).toEqual({ state: 'paused-connection' })
  })

  it('only when it is not too early to resume', async () => {
    const { jobStorage, askedRoles, job } = preparedJob()
    await jobStorage.savePause({ state: 'quota-exhausted', notBefore: 1000 })

    expect(await job.run(() => Promise.resolve())).toEqual({ status: 'refused', notBefore: 1000 })

    expect(askedRoles).toEqual([])
  })

  it('and pauses when Spotify refuses one of them', async () => {
    const { jobStorage, job } = preparedJob({ DESTINATION: FORBIDDEN_ERROR })
    const pause = { state: 'paused-forbidden', role: 'DESTINATION' }

    expect(await job.run(() => Promise.resolve())).toEqual({ status: 'paused', pause })

    expect(await jobStorage.pause()).toEqual(pause)
    expect(await jobStorage.accountProfileByRole()).toBeNull()
  })
})
