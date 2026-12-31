import type { Clock } from '../../src/spotify/clock.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import { field } from '../../src/spotify/json-fields.ts'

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
  private requestCount = 0

  constructor(httpClient: HttpClient, clock: Clock, print: (line: string) => void) {
    this.httpClient = httpClient
    this.clock = clock
    this.print = print
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    this.requestCount += 1
    const { pathname, search, searchParams } = new URL(request.url)
    const target = pathname.replace(/^\/v1/, '') + decodeURIComponent(search)
    const start = `#${this.requestCount}  ${this.clock.now()} ms  ${request.method} ${target}`
    const response = await this.httpClient.send(request)
    this.print(`${start}${contentText(searchParams, request.body)}  ${response.status}`)
    return response
  }
}
