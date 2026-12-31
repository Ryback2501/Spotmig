import type { FakeTokens } from '../../src/fake/fake-tokens.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import { RequestCounter, type RequestSelector } from './request-counter.ts'
import type { RunPhase } from './run-phase.ts'

interface TokenExpiry {
  readonly expirySelectors: readonly RequestSelector[]
  readonly runPhase: RunPhase
}

export class ExpiringHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly fakeTokens: FakeTokens
  private readonly requestCounter: RequestCounter
  private pendingSelectors: readonly RequestSelector[]

  constructor(
    httpClient: HttpClient,
    fakeTokens: FakeTokens,
    { expirySelectors, runPhase }: TokenExpiry,
  ) {
    this.httpClient = httpClient
    this.fakeTokens = fakeTokens
    this.pendingSelectors = expirySelectors
    this.requestCounter = new RequestCounter(runPhase)
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    return this.requestCounter.follow(request, () => {
      this.expireSelectedToken(request)
      return this.httpClient.send(request)
    })
  }

  private expireSelectedToken({ accessToken }: HttpRequest): void {
    const laterSelectors = this.pendingSelectors.filter(
      (selector) => !this.requestCounter.isAt(selector),
    )
    if (laterSelectors.length < this.pendingSelectors.length) {
      this.pendingSelectors = laterSelectors
      this.fakeTokens.refuseAccessToken(accessToken)
    }
  }
}
