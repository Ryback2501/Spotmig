import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { refusal } from './fake-responses.ts'
import type { FakeTokens } from './fake-tokens.ts'

export class TokenCheckingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly fakeTokens: FakeTokens

  constructor(httpClient: HttpClient, fakeTokens: FakeTokens) {
    this.httpClient = httpClient
    this.fakeTokens = fakeTokens
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const accountToken = this.fakeTokens.accountToken(request.accessToken)
    return accountToken === null
      ? Promise.resolve(refusal(401, 'token-not-accepted'))
      : this.httpClient.send({ ...request, accessToken: accountToken })
  }
}
