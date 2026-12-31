import { ACCOUNT_REQUEST } from '../../src/spotify/account-ids.ts'
import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../../src/spotify/http-client.ts'
import { field, numberField } from '../../src/spotify/json-fields.ts'
import { RequestCounter } from './request-counter.ts'
import type { RequestLog } from './request-log.ts'
import type { RunPhase } from './run-phase.ts'

function uriCount(searchParams: URLSearchParams, body: unknown): number {
  const uris = body === undefined ? searchParams.get('uris')?.split(',') : field(body, 'uris')
  return Array.isArray(uris) ? uris.length : 0
}

function contentText(searchParams: URLSearchParams, body: unknown): string {
  const count = uriCount(searchParams, body)
  const countText = count === 0 ? '' : `  ${count} uris`
  return body === undefined ? countText : `${countText}  ${JSON.stringify(body)}`
}

function totalText(url: string, { status, body }: HttpResponse): string {
  const fields = new URL(url).searchParams.get('fields') ?? ''
  const asksForTotal = status === 200 && fields.split(',').includes('total')
  return asksForTotal ? `  total ${numberField(body, 'total')}` : ''
}

function apiPath(url: string): string {
  return new URL(url).pathname.replace(/^\/v1/, '')
}

export class LoggingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly requestLog: RequestLog
  private readonly requestCounter: RequestCounter

  constructor(httpClient: HttpClient, requestLog: RequestLog, runPhase: RunPhase) {
    this.httpClient = httpClient
    this.requestLog = requestLog
    this.requestCounter = new RequestCounter(runPhase)
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const startedAt = this.requestLog.clock.now()
    try {
      const response = await this.requestCounter.follow(request, () =>
        this.httpClient.send(request),
      )
      const outcome = `${response.status}${totalText(request.url, response)}`
      this.printRequest(request, startedAt, outcome)
      return response
    } catch (error) {
      if (error instanceof NetworkError) {
        this.printRequest(request, startedAt, 'network error')
      }
      throw error
    }
  }

  private printRequest(request: HttpRequest, startedAt: number, outcome: string): void {
    const { method, url, body } = request
    const { search, searchParams } = new URL(url)
    const target = `${method} ${apiPath(url)}${decodeURIComponent(search)}`
    const content = `${this.accountText(request)}${contentText(searchParams, body)}`
    const requestNumber = this.requestCounter.requestNumber()
    this.requestLog.print(`#${requestNumber}  ${startedAt} ms  ${target}${content}  ${outcome}`)
  }

  private accountText({ url, accessToken }: HttpRequest): string {
    const isAccountRequest = apiPath(url) === ACCOUNT_REQUEST.path
    return isAccountRequest ? ` (${this.requestLog.fakeTokens.accountRole(accessToken)})` : ''
  }
}
