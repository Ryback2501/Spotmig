import type {
  AccountHttpClient,
  AccountRequest,
  HttpResponse,
} from '../../src/spotify/http-client.ts'
import type { InterruptionPoint } from './interruption-point.ts'

export class InterruptingHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly interruptionPoint: InterruptionPoint

  constructor(httpClient: AccountHttpClient, interruptionPoint: InterruptionPoint) {
    this.httpClient = httpClient
    this.interruptionPoint = interruptionPoint
  }

  send(request: AccountRequest): Promise<HttpResponse> {
    return this.interruptionPoint.follow(request, () => this.httpClient.send(request))
  }
}
