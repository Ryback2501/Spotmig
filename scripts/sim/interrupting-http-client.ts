import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'

export class SimulatedInterruption extends Error {
  override readonly name = 'SimulatedInterruption'
}

export class InterruptingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly lastRequestNumber: number
  private requestCount = 0

  constructor(httpClient: HttpClient, lastRequestNumber: number) {
    this.httpClient = httpClient
    this.lastRequestNumber = lastRequestNumber
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    if (this.requestCount === this.lastRequestNumber) {
      return Promise.reject(
        new SimulatedInterruption(`Interrupted after request ${this.lastRequestNumber}`),
      )
    }
    this.requestCount += 1
    return this.httpClient.send(request)
  }
}
