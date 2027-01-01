import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'

export interface RequestProblem {
  readonly isAffected: (request: HttpRequest) => boolean
  readonly respond: () => Promise<HttpResponse>
  readonly endsByItself: boolean
}

export class ProblemCausingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private requestProblem: RequestProblem | null
  private hasLetOneThrough = false

  constructor(httpClient: HttpClient, requestProblem: RequestProblem | null) {
    this.httpClient = httpClient
    this.requestProblem = requestProblem
  }

  endProblem(): void {
    this.requestProblem = null
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    const { requestProblem } = this
    if (requestProblem === null || !requestProblem.isAffected(request)) {
      return this.httpClient.send(request)
    }
    if (!this.hasLetOneThrough) {
      this.hasLetOneThrough = true
      return this.httpClient.send(request)
    }
    if (requestProblem.endsByItself) {
      this.endProblem()
    }
    return requestProblem.respond()
  }
}
