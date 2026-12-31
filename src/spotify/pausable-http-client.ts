import type { AccountHttpClient, AccountRequest, HttpResponse } from './http-client.ts'
import type { UserPause } from './user-pause.ts'

export class PausableHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly userPause: UserPause

  constructor(httpClient: AccountHttpClient, userPause: UserPause) {
    this.httpClient = httpClient
    this.userPause = userPause
  }

  send(request: AccountRequest): Promise<HttpResponse> {
    const parts = [this.httpClient, this.userPause, request].length
    return Promise.reject(new Error(`not implemented: a pausable request with ${parts} parts`))
  }
}
