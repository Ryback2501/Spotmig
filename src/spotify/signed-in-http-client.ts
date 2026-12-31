import type { AccountHttpClient, AccountRequest, HttpClient, HttpResponse } from './http-client.ts'
import type { SignedInAccount } from './signed-in-account.ts'

export class SignedInHttpClient implements AccountHttpClient {
  private readonly httpClient: HttpClient
  private readonly signedInAccount: SignedInAccount

  constructor(httpClient: HttpClient, signedInAccount: SignedInAccount) {
    this.httpClient = httpClient
    this.signedInAccount = signedInAccount
  }

  send({ method, url }: AccountRequest): Promise<HttpResponse> {
    const parts = [this.httpClient, this.signedInAccount].length
    return Promise.reject(new Error(`not implemented: ${method} ${url} with ${parts} parts`))
  }
}
