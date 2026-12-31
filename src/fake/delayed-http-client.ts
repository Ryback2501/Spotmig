import type { Clock } from '../spotify/clock.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'

export class DelayedHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly clock: Clock
  private readonly delayMilliseconds: number

  constructor(httpClient: HttpClient, clock: Clock, delayMilliseconds: number) {
    this.httpClient = httpClient
    this.clock = clock
    this.delayMilliseconds = delayMilliseconds
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    await this.clock.sleep(this.delayMilliseconds)
    return this.httpClient.send(request)
  }
}
