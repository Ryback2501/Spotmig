import type {
  AccountHttpClient,
  AccountRequest,
  HttpResponse,
} from '../../src/spotify/http-client.ts'
import type { UserPause } from '../../src/spotify/user-pause.ts'
import type { PausePoint } from './pause-point.ts'

export class PausingHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly pausePoint: PausePoint
  private readonly userPause: UserPause

  constructor(httpClient: AccountHttpClient, pausePoint: PausePoint, userPause: UserPause) {
    this.httpClient = httpClient
    this.pausePoint = pausePoint
    this.userPause = userPause
  }

  send(request: AccountRequest): Promise<HttpResponse> {
    return this.pausePoint.follow(request, () => this.httpClient.send(request), this.userPause)
  }
}
