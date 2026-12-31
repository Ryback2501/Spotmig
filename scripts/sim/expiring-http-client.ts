import type { FakeTokens } from '../../src/fake/fake-tokens.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import { RequestCounter, type RequestSelector } from './request-counter.ts'

export class ExpiringHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly fakeTokens: FakeTokens
  private readonly requestCounter = new RequestCounter()
  private pendingSelectors: readonly RequestSelector[]

  constructor(
    httpClient: HttpClient,
    fakeTokens: FakeTokens,
    expirySelectors: readonly RequestSelector[],
  ) {
    this.httpClient = httpClient
    this.fakeTokens = fakeTokens
    this.pendingSelectors = expirySelectors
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
