import {
  type AccountHttpClient,
  type AccountRequest,
  type HttpResponse,
  NetworkError,
} from './http-client.ts'
import { canReadAgain, canWriteAgain, RequestRetries } from './request-retries.ts'
import type { StoredWait } from './stored-wait.ts'

export class RetryingHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly requestRetries: RequestRetries

  constructor(httpClient: AccountHttpClient, storedWait: StoredWait, random: () => number) {
    this.httpClient = httpClient
    this.requestRetries = new RequestRetries(storedWait, random)
  }

  async send(request: AccountRequest): Promise<HttpResponse> {
    const outcome = await this.requestRetries.send(
      () => this.httpClient.send(request),
      request.method === 'GET' ? canReadAgain : canWriteAgain,
    )
    if (outcome instanceof NetworkError) {
      throw outcome
    }
    return outcome
  }
}
