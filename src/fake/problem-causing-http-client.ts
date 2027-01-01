import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'

export interface RequestProblem {
  readonly isAffected: (request: HttpRequest) => boolean
  readonly respond: (apply: () => Promise<HttpResponse>) => Promise<HttpResponse>
  readonly endsByItself: boolean
}

type StrikeListener = () => Promise<void>

export class ProblemCausingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private requestProblem: RequestProblem | null
  private readonly strikeListener: StrikeListener
  private hasLetOneThrough = false
  private hasStruck = false

  constructor(
    httpClient: HttpClient,
    requestProblem: RequestProblem | null,
    strikeListener: StrikeListener,
  ) {
    this.httpClient = httpClient
    this.strikeListener = strikeListener
    this.requestProblem = requestProblem
  }

  endProblem(): void {
    if (this.hasStruck) {
      this.requestProblem = null
    }
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const { requestProblem } = this
    if (requestProblem === null || !requestProblem.isAffected(request)) {
      return this.httpClient.send(request)
    }
    if (!this.hasLetOneThrough) {
      this.hasLetOneThrough = true
      return this.httpClient.send(request)
    }
    this.hasStruck = true
    if (requestProblem.endsByItself) {
      this.endProblem()
    }
    await this.strikeListener()
    return requestProblem.respond(() => this.httpClient.send(request))
  }
}
