import { describe, expect, it } from 'vitest'

import {
  type HttpClient,
  type HttpMethod,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../src/spotify/http-client.ts'
import { RetryingHttpClient } from '../src/spotify/retrying-http-client.ts'
import { SignedInHttpClient } from '../src/spotify/signed-in-http-client.ts'
import { TokenRefreshError } from '../src/spotify/token-refresh.ts'
import { FIRST_TOKENS, signedInParts } from './signed-in-parts.ts'

const DONE: HttpResponse = { status: 200, body: { id: 'done' } }
const REFUSED: HttpResponse = { status: 401, body: {} }
const RATE_LIMIT: HttpResponse = { status: 429, body: {}, retryAfter: '1' }
const UNAVAILABLE: HttpResponse = { status: 503, body: {} }

class ScriptedHttpClient implements HttpClient {
  readonly requests: HttpRequest[] = []
  private readonly responses: readonly HttpResponse[]

  constructor(responses: readonly HttpResponse[]) {
    this.responses = responses
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const response = this.responses[this.requests.length] ?? DONE
    this.requests.push(request)
    return Promise.resolve(response)
  }
}

function preparedClient(
  responses: readonly HttpResponse[],
  refreshOutcomes: readonly (HttpResponse | Error)[] = [],
) {
  const parts = signedInParts(refreshOutcomes)
  const spotify = new ScriptedHttpClient(responses)
  const signedInHttpClient = new SignedInHttpClient(spotify, parts.signedInAccount)
  const retryingHttpClient = new RetryingHttpClient(signedInHttpClient, parts.storedWait, () => 0.5)
  return { ...parts, spotify, signedInHttpClient, retryingHttpClient }
}

function requestWith(method: HttpMethod) {
  return { method, url: 'https://api.spotify.com/v1/me/library', body: { uris: ['a'] } }
}

function sentTokens({ requests }: ScriptedHttpClient): readonly string[] {
  return requests.map(({ accessToken }) => accessToken)
}

describe('SignedInHttpClient', () => {
  it("sends the request with the account's access token", async () => {
    const { formClient, spotify, signedInHttpClient } = preparedClient([])

    expect(await signedInHttpClient.send(requestWith('GET'))).toEqual(DONE)

    expect(spotify.requests).toEqual([{ ...requestWith('GET'), accessToken: 'access-1' }])
    expect(formClient.requests).toEqual([])
  })

  it.each(['GET', 'POST', 'PUT'] as const)(
    'sends a %s once more with the new token after a 401',
    async (method) => {
      const { formClient, spotify, signedInHttpClient } = preparedClient([REFUSED])

      expect(await signedInHttpClient.send(requestWith(method))).toEqual(DONE)

      expect(spotify.requests).toEqual([
        { ...requestWith(method), accessToken: 'access-1' },
        { ...requestWith(method), accessToken: 'access-2' },
      ])
      expect(formClient.requests).toHaveLength(1)
    },
  )

  it('gives back a second 401 without another refresh, and keeps the tokens', async () => {
    const { formClient, tokenStorage, spotify, signedInHttpClient } = preparedClient([
      REFUSED,
      REFUSED,
    ])

    expect(await signedInHttpClient.send(requestWith('GET'))).toEqual(REFUSED)

    expect(spotify.requests).toHaveLength(2)
    expect(formClient.requests).toHaveLength(1)
    expect(await tokenStorage.tokens()).toMatchObject({ accessToken: 'access-2' })
  })

  it('refreshes again for another request', async () => {
    const { formClient, signedInHttpClient } = preparedClient([REFUSED, DONE, REFUSED, DONE])

    await signedInHttpClient.send(requestWith('GET'))
    await signedInHttpClient.send(requestWith('GET'))

    expect(formClient.requests).toHaveLength(2)
  })
})

describe('SignedInHttpClient inside a RetryingHttpClient', () => {
  it('refreshes only once for a request that is sent again', async () => {
    const { formClient, spotify, retryingHttpClient } = preparedClient([
      REFUSED,
      UNAVAILABLE,
      REFUSED,
    ])

    expect(await retryingHttpClient.send(requestWith('GET'))).toEqual(REFUSED)

    expect(spotify.requests).toHaveLength(3)
    expect(formClient.requests).toHaveLength(1)
  })

  it('does not count the extra send toward the 5 times', async () => {
    const { spotify, retryingHttpClient } = preparedClient([
      ...Array<HttpResponse>(4).fill(RATE_LIMIT),
      REFUSED,
    ])

    expect(await retryingHttpClient.send(requestWith('POST'))).toEqual(DONE)

    expect(spotify.requests).toHaveLength(6)
  })

  it('renews a token that expired while it waited, before it sends again', async () => {
    const { formClient, spotify, retryingHttpClient } = preparedClient([
      { ...RATE_LIMIT, retryAfter: '3600' },
    ])

    expect(await retryingHttpClient.send(requestWith('GET'))).toEqual(DONE)

    expect(sentTokens(spotify)).toEqual(['access-1', 'access-2'])
    expect(formClient.sentAt).toEqual([3_600_000])
  })

  it('does not send the request again when the refresh fails 5 times', async () => {
    const networkErrors = Array<Error>(30).fill(new NetworkError('network down'))
    const { formClient, tokenStorage, spotify, retryingHttpClient } = preparedClient(
      [REFUSED],
      networkErrors,
    )

    await expect(retryingHttpClient.send(requestWith('GET'))).rejects.toBeInstanceOf(
      TokenRefreshError,
    )

    expect(spotify.requests).toHaveLength(1)
    expect(formClient.requests).toHaveLength(5)
    expect(await tokenStorage.tokens()).toEqual(FIRST_TOKENS)
  })
})
