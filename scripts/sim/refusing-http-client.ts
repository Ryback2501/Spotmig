import type { FakeTokens } from '../../src/fake/fake-tokens.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'

const ACCOUNT_PATH = '/v1/me'

export class RefusingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly fakeTokens: FakeTokens
  private readonly refusedRole: Role

  constructor(httpClient: HttpClient, fakeTokens: FakeTokens, refusedRole: Role) {
    this.httpClient = httpClient
    this.fakeTokens = fakeTokens
    this.refusedRole = refusedRole
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const isForRefusedRole = this.fakeTokens.accountRole(request.accessToken) === this.refusedRole
    if (isForRefusedRole && new URL(request.url).pathname !== ACCOUNT_PATH) {
      this.fakeTokens.refuseAllTokens(this.refusedRole)
    }
    return this.httpClient.send(request)
  }
}
