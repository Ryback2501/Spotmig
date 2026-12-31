import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../../src/spotify/http-client.ts'
import type { InjectedError } from './error-options.ts'
import { RequestCounter } from './request-counter.ts'

export class FailingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly injectedError: InjectedError
  private readonly requestCounter = new RequestCounter()
  private failureCount = 0

  constructor(httpClient: HttpClient, injectedError: InjectedError) {
    this.httpClient = httpClient
    this.injectedError = injectedError
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    return this.requestCounter.follow(request, () => this.sendOrFail(request))
  }

  private sendOrFail(request: HttpRequest): Promise<HttpResponse> {
    const { selector, outcome, times } = this.injectedError
    if (this.failureCount === times || !this.requestCounter.isAt(selector)) {
      return this.httpClient.send(request)
    }
    this.failureCount += 1
    return outcome instanceof NetworkError ? Promise.reject(outcome) : Promise.resolve(outcome)
  }
}
