import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../spotify/http-client.ts'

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
  private failAnswer: (error: NetworkError) => void = () => undefined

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

  loseAnswer(): void {
    this.failAnswer(new NetworkError('the answer was lost'))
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
    const lostAnswer = new Promise<never>((_resolve, reject) => {
      this.failAnswer = reject
    })
    const response = requestProblem.respond(() => this.httpClient.send(request))
    return Promise.race([response, lostAnswer])
  }
}
