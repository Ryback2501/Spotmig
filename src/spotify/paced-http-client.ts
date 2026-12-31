import type { Clock } from './clock.ts'
import type { HttpClient, HttpRequest, HttpResponse } from './http-client.ts'

export class PacedHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly clock: Clock
  private readonly gapMilliseconds: number
  private previousRequest: Promise<unknown> = Promise.resolve()
  private earliestStart = 0

  constructor(httpClient: HttpClient, clock: Clock, gapMilliseconds: number) {
    this.httpClient = httpClient
    this.clock = clock
    this.gapMilliseconds = gapMilliseconds
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const response = this.previousRequest.then(() => this.sendAfterGap(request))
    this.previousRequest = Promise.allSettled([response])
    return response
  }

  private async sendAfterGap(request: HttpRequest): Promise<HttpResponse> {
    const remainingGap = this.earliestStart - this.clock.now()
    await this.clock.sleep(Math.min(Math.max(0, remainingGap), this.gapMilliseconds))
    try {
      return await this.httpClient.send(request)
    } finally {
      this.earliestStart = this.clock.now() + this.gapMilliseconds
    }
  }
}
