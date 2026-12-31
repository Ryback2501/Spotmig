import type { AccountHttpClient, AccountRequest, HttpClient, HttpResponse } from './http-client.ts'
import type { SignedInAccount } from './signed-in-account.ts'

const UNAUTHORIZED_STATUS = 401

export class SignedInHttpClient implements AccountHttpClient {
  private readonly httpClient: HttpClient
  private readonly signedInAccount: SignedInAccount
  private readonly refreshedRequests = new WeakSet<AccountRequest>()

  constructor(httpClient: HttpClient, signedInAccount: SignedInAccount) {
    this.httpClient = httpClient
    this.signedInAccount = signedInAccount
  }

  async send(request: AccountRequest): Promise<HttpResponse> {
    const accessToken = await this.signedInAccount.accessToken()
    const response = await this.httpClient.send({ ...request, accessToken })
    if (response.status !== UNAUTHORIZED_STATUS || this.refreshedRequests.has(request)) {
      return response
    }
    this.refreshedRequests.add(request)
    const newAccessToken = await this.signedInAccount.accessTokenAfterRefusal(accessToken)
    return this.httpClient.send({ ...request, accessToken: newAccessToken })
  }
}
