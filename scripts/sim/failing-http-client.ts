import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../../src/spotify/http-client.ts'
import { optionalField } from '../../src/spotify/json-fields.ts'
import type { RequestOutcome } from '../../src/spotify/request-retries.ts'
import { RequestCounter, type RequestSelector } from './request-counter.ts'
import type { RunPhase } from './run-phase.ts'

export interface InjectedError {
  readonly selector: RequestSelector
  readonly outcome: RequestOutcome
  readonly times: number
  readonly appliedUriCount: number
}

function withFirstUris(request: HttpRequest, uriCount: number): HttpRequest {
  const uris = optionalField(request.body, 'uris')
  return Array.isArray(uris)
    ? { ...request, body: Object.assign({}, request.body, { uris: uris.slice(0, uriCount) }) }
    : request
}

export class FailingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly injectedError: InjectedError
  private readonly requestCounter: RequestCounter
  private failureCount = 0

  constructor(httpClient: HttpClient, injectedError: InjectedError, runPhase: RunPhase) {
    this.httpClient = httpClient
    this.injectedError = injectedError
    this.requestCounter = new RequestCounter(runPhase)
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    return this.requestCounter.follow(request, () => this.sendOrFail(request))
  }

  private async sendOrFail(request: HttpRequest): Promise<HttpResponse> {
    const { selector, outcome, times, appliedUriCount } = this.injectedError
    if (this.failureCount === times || !this.requestCounter.isAt(selector)) {
      return this.httpClient.send(request)
    }
    this.failureCount += 1
    if (appliedUriCount > 0) {
      await this.httpClient.send(withFirstUris(request, appliedUriCount))
    }
    if (outcome instanceof NetworkError) {
      throw outcome
    }
    return outcome
  }
}
