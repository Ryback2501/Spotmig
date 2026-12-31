import type {
  AccountHttpClient,
  AccountRequest,
  HttpResponse,
} from '../../src/spotify/http-client.ts'
import type { RequestAllowance } from './request-allowance.ts'

export class InterruptingHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly requestAllowance: RequestAllowance

  constructor(httpClient: AccountHttpClient, requestAllowance: RequestAllowance) {
    this.httpClient = httpClient
    this.requestAllowance = requestAllowance
  }

  async send(request: AccountRequest): Promise<HttpResponse> {
    this.requestAllowance.useOne()
    return this.httpClient.send(request)
  }
}
