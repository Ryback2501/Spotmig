import type { Clock } from '../../src/spotify/clock.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import { field } from '../../src/spotify/json-fields.ts'

function bodyText(body: unknown): string {
  if (body === undefined) {
    return ''
  }
  const uris = field(body, 'uris')
  const uriCount = Array.isArray(uris) ? `  ${uris.length} uris` : ''
  return `${uriCount}  ${JSON.stringify(body)}`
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
    const { pathname, search } = new URL(request.url)
    const target = pathname.replace(/^\/v1/, '') + decodeURIComponent(search)
    const start = `#${this.requestCount}  ${this.clock.now()} ms  ${request.method} ${target}`
    const response = await this.httpClient.send(request)
    this.print(`${start}${bodyText(request.body)}  ${response.status}`)
    return response
  }
}
