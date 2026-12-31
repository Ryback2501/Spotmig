import type {
  AccountHttpClient,
  AccountRequest,
  HttpResponse,
} from '../../src/spotify/http-client.ts'

export class SimulatedInterruption extends Error {
  override readonly name = 'SimulatedInterruption'
}

export class InterruptingHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly lastRequestNumber: number
  private requestCount = 0

  constructor(httpClient: AccountHttpClient, lastRequestNumber: number) {
    this.httpClient = httpClient
    this.lastRequestNumber = lastRequestNumber
  }

  send(request: AccountRequest): Promise<HttpResponse> {
    if (this.requestCount === this.lastRequestNumber) {
      return Promise.reject(
        new SimulatedInterruption(`Interrupted after request ${this.lastRequestNumber}`),
      )
    }
    this.requestCount += 1
    return this.httpClient.send(request)
  }
}
