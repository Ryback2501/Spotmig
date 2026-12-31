import type { FakeTokens } from '../../src/fake/fake-tokens.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'

const ACCOUNT_PATH = '/v1/me'

export class RejectingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly fakeTokens: FakeTokens
  private readonly rejectedRole: Role

  constructor(httpClient: HttpClient, fakeTokens: FakeTokens, rejectedRole: Role) {
    this.httpClient = httpClient
    this.fakeTokens = fakeTokens
    this.rejectedRole = rejectedRole
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const isForRejectedRole = this.fakeTokens.accountRole(request.accessToken) === this.rejectedRole
    if (isForRejectedRole && new URL(request.url).pathname !== ACCOUNT_PATH) {
      this.fakeTokens.rejectAllTokens(this.rejectedRole)
    }
    return this.httpClient.send(request)
  }
}
