import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'

export class SimulatedInterruption extends Error {
  override readonly name = 'SimulatedInterruption'
}

export class InterruptingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly lastRequest: number
  private requestCount = 0

  constructor(httpClient: HttpClient, lastRequest: number) {
    this.httpClient = httpClient
    this.lastRequest = lastRequest
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    if (this.requestCount === this.lastRequest) {
      return Promise.reject(
        new SimulatedInterruption(`Interrupted after request ${this.lastRequest}`),
      )
    }
    this.requestCount += 1
    return this.httpClient.send(request)
  }
}
