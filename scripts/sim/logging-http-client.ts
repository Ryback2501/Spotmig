import type { Clock } from '../../src/spotify/clock.ts'
import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../../src/spotify/http-client.ts'
import { field } from '../../src/spotify/json-fields.ts'
import { RequestCounter } from './request-counter.ts'

function uriCount(searchParams: URLSearchParams, body: unknown): number {
  const uris = body === undefined ? searchParams.get('uris')?.split(',') : field(body, 'uris')
  return Array.isArray(uris) ? uris.length : 0
}

function contentText(searchParams: URLSearchParams, body: unknown): string {
  const count = uriCount(searchParams, body)
  const countText = count === 0 ? '' : `  ${count} uris`
  return body === undefined ? countText : `${countText}  ${JSON.stringify(body)}`
}

export class LoggingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly clock: Clock
  private readonly print: (line: string) => void
  private readonly requestCounter = new RequestCounter()

  constructor(httpClient: HttpClient, clock: Clock, print: (line: string) => void) {
    this.httpClient = httpClient
    this.clock = clock
    this.print = print
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const startedAt = this.clock.now()
    try {
      const response = await this.requestCounter.follow(request, () =>
        this.httpClient.send(request),
      )
      this.printRequest(request, startedAt, String(response.status))
      return response
    } catch (error) {
      if (error instanceof NetworkError) {
        this.printRequest(request, startedAt, 'network error')
      }
      throw error
    }
  }

  private printRequest(
    { method, url, body }: HttpRequest,
    startedAt: number,
    outcome: string,
  ): void {
    const { pathname, search, searchParams } = new URL(url)
    const target = pathname.replace(/^\/v1/, '') + decodeURIComponent(search)
    const start = `#${this.requestCounter.requestNumber()}  ${startedAt} ms  ${method} ${target}`
    this.print(`${start}${contentText(searchParams, body)}  ${outcome}`)
  }
}
