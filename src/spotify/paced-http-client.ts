import type { Clock } from './clock.ts'
import type { HttpClient, HttpRequest, HttpResponse } from './http-client.ts'

export class PacedHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly clock: Clock
  private readonly gapMilliseconds: number

  constructor(httpClient: HttpClient, clock: Clock, gapMilliseconds: number) {
    this.httpClient = httpClient
    this.clock = clock
    this.gapMilliseconds = gapMilliseconds
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const parts = [request.method, this.gapMilliseconds, this.clock.now(), typeof this.httpClient]
    return Promise.reject(new Error(`not implemented: ${parts.join(' ')}`))
  }
}
