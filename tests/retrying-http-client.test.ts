import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import {
  type HttpClient,
  type HttpMethod,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../src/spotify/http-client.ts'
import { RetryingHttpClient } from '../src/spotify/retrying-http-client.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'

const DONE: HttpResponse = { status: 200, body: { id: 'done' } }
const RATE_LIMIT: HttpResponse = { status: 429, body: { error: { status: 429 } } }
const QUOTA_EXHAUSTED: HttpResponse = {
  status: 429,
  body: { error: { status: 429, reason: 'QUOTA_EXCEEDED' } },
  retryAfter: '1',
}
const NETWORK_DOWN = new NetworkError('network down')
const WRITE_METHODS = ['POST', 'PUT'] as const

class ScriptedHttpClient implements HttpClient {
  readonly sentAt: number[] = []
  readonly requests: HttpRequest[] = []
  private readonly clock: SimulatedClock
  private readonly outcomes: readonly (HttpResponse | Error)[]

  constructor(clock: SimulatedClock, outcomes: readonly (HttpResponse | Error)[]) {
    this.clock = clock
    this.outcomes = outcomes
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const outcome = this.outcomes[this.sentAt.length] ?? DONE
    this.sentAt.push(this.clock.now())
    this.requests.push(request)
    return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome)
  }
}

function requestWith(method: HttpMethod): HttpRequest {
  return { method, url: 'https://api.spotify.com/v1/me', accessToken: 'token' }
}

function preparedClient(outcomes: readonly (HttpResponse | Error)[], random = 0.5) {
  const clock = new SimulatedClock()
  const jobStorage = new MemoryJobStorage()
  const spotify = new ScriptedHttpClient(clock, outcomes)
  const storedWait = new StoredWait(clock, jobStorage)
  const httpClient = new RetryingHttpClient(spotify, storedWait, () => random)
  return { jobStorage, spotify, httpClient }
}

function status(statusCode: number): HttpResponse {
  return { status: statusCode, body: {} }
}

describe('RetryingHttpClient after a rate limit', () => {
  it.each(['GET', ...WRITE_METHODS] as const)(
    'sends a %s again after exactly the Retry-After',
    async (method) => {
      const { spotify, httpClient } = preparedClient([{ ...RATE_LIMIT, retryAfter: '7' }])
      const request = requestWith(method)

      const response = await httpClient.send(request)

      expect(response).toEqual(DONE)
      expect(spotify.sentAt).toEqual([0, 7000])
      expect(spotify.requests).toEqual([request, request])
    },
  )

  it('waits a random part of 1, 2, 4 and 8 s when it cannot read the Retry-After', async () => {
    const { spotify, httpClient } = preparedClient(Array(4).fill(RATE_LIMIT), 0.5)

    await httpClient.send(requestWith('GET'))

    expect(spotify.sentAt).toEqual([0, 500, 1500, 3500, 7500])
  })

  it.each(['soon', '-7', '1.5', ''])('cannot read %j as a Retry-After', async (retryAfter) => {
    const { spotify, httpClient } = preparedClient([{ ...RATE_LIMIT, retryAfter }])

    await httpClient.send(requestWith('GET'))

    expect(spotify.sentAt).toEqual([0, 500])
  })

  it('gives back the 5th refusal, and does not wait after it', async () => {
    const lastRefusal = { ...RATE_LIMIT, retryAfter: '600' }
    const { jobStorage, spotify, httpClient } = preparedClient([
      ...Array<HttpResponse>(4).fill({ ...RATE_LIMIT, retryAfter: '1' }),
      lastRefusal,
    ])

    const response = await httpClient.send(requestWith('GET'))

    expect(response).toEqual(lastRefusal)
    expect(spotify.sentAt).toEqual([0, 1000, 2000, 3000, 4000])
    expect(await jobStorage.wait()).toEqual({ end: 4000, reason: 'rate-limit' })
  })

  it('counts the 5 attempts for each request on its own', async () => {
    const { spotify, httpClient } = preparedClient([
      ...Array<HttpResponse>(4).fill(RATE_LIMIT),
      DONE,
      ...Array<HttpResponse>(4).fill(RATE_LIMIT),
    ])

    await httpClient.send(requestWith('GET'))
    const response = await httpClient.send(requestWith('GET'))

    expect(response).toEqual(DONE)
    expect(spotify.sentAt).toHaveLength(10)
  })
})

describe('RetryingHttpClient after a network error or a 5xx', () => {
  it.each([
    ['a network error', NETWORK_DOWN],
    ['a 500', status(500)],
    ['a 503', status(503)],
    ['a 503 with a Retry-After', { ...status(503), retryAfter: '7' }],
  ])('sends a read again after %s, with random waits', async (_name, outcome) => {
    const { spotify, httpClient } = preparedClient([outcome, outcome])

    const response = await httpClient.send(requestWith('GET'))

    expect(response).toEqual(DONE)
    expect(spotify.sentAt).toEqual([0, 500, 1500])
  })

  it.each(WRITE_METHODS)('never sends a %s again', async (method) => {
    const refused = preparedClient([status(503)])
    const disconnected = preparedClient([NETWORK_DOWN])

    expect(await refused.httpClient.send(requestWith(method))).toEqual(status(503))
    await expect(disconnected.httpClient.send(requestWith(method))).rejects.toThrow(NETWORK_DOWN)

    expect(refused.spotify.sentAt).toEqual([0])
    expect(disconnected.spotify.sentAt).toEqual([0])
  })

  it('fails with the network error when the 5th read fails too', async () => {
    const { spotify, httpClient } = preparedClient(Array(6).fill(NETWORK_DOWN))

    await expect(httpClient.send(requestWith('GET'))).rejects.toThrow(NETWORK_DOWN)

    expect(spotify.sentAt).toHaveLength(5)
  })

  it('counts different errors of the same request together', async () => {
    const outcomes = [RATE_LIMIT, status(503), NETWORK_DOWN, RATE_LIMIT, status(502)]
    const { spotify, httpClient } = preparedClient(outcomes)

    expect(await httpClient.send(requestWith('GET'))).toEqual(status(502))

    expect(spotify.sentAt).toHaveLength(5)
  })
})

describe('RetryingHttpClient without sending again', () => {
  it.each([
    ['an exhausted quota', QUOTA_EXHAUSTED],
    ['a 400', status(400)],
    ['a 401', status(401)],
    ['a 403', status(403)],
    ['a 404', status(404)],
  ])('gives back %s at once', async (_name, response) => {
    const { jobStorage, spotify, httpClient } = preparedClient([response])

    expect(await httpClient.send(requestWith('GET'))).toEqual(response)

    expect(spotify.sentAt).toEqual([0])
    expect(await jobStorage.wait()).toBeNull()
  })

  it.each<[string, HttpResponse, string]>([
    ['a rate limit without a time', RATE_LIMIT, 'rate-limit'],
    ['a 503', status(503), 'connection-problem'],
  ])('stores why it waits after %s', async (_name, response, reason) => {
    const { jobStorage, httpClient } = preparedClient([response, DONE])

    await httpClient.send(requestWith('GET'))

    expect(await jobStorage.wait()).toEqual({ end: 500, reason })
  })

  it('lets any other error through at once', async () => {
    const { spotify, httpClient } = preparedClient([new Error('a bug')])

    await expect(httpClient.send(requestWith('GET'))).rejects.toThrow('a bug')

    expect(spotify.sentAt).toEqual([0])
  })
})

describe('RetryingHttpClient over the storage of an interrupted one', () => {
  it('sends nothing before the stored wait ends', async () => {
    const { jobStorage, spotify, httpClient } = preparedClient([])
    await jobStorage.saveWait({ end: 600_200, reason: 'rate-limit' })

    await httpClient.send(requestWith('GET'))

    expect(spotify.sentAt).toEqual([600_200])
  })
})
