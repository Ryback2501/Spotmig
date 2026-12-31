import type { AccountHttpClient, AccountRequest, HttpResponse } from './http-client.ts'
import type { UserPause } from './user-pause.ts'

export class PausableHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly userPause: UserPause

  constructor(httpClient: AccountHttpClient, userPause: UserPause) {
    this.httpClient = httpClient
    this.userPause = userPause
  }

  async send(request: AccountRequest): Promise<HttpResponse> {
    this.userPause.stopIfRequested()
    return this.httpClient.send(request)
  }
}
