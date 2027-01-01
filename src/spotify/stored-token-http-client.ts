import type { AccountHttpClient, AccountRequest, HttpClient, HttpResponse } from './http-client.ts'
import { SignInNeededError } from './signed-in-account.ts'
import type { TokenStorage } from './token-storage.ts'

export class StoredTokenHttpClient implements AccountHttpClient {
  private readonly httpClient: HttpClient
  private readonly tokenStorage: TokenStorage

  constructor(httpClient: HttpClient, tokenStorage: TokenStorage) {
    this.httpClient = httpClient
    this.tokenStorage = tokenStorage
  }

  async send(request: AccountRequest): Promise<HttpResponse> {
    const tokens = await this.tokenStorage.tokens()
    if (tokens === null) {
      throw new SignInNeededError(this.tokenStorage.role)
    }
    return this.httpClient.send({ ...request, accessToken: tokens.accessToken })
  }
}
