import type { AccountRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import type { UserPause } from '../../src/spotify/user-pause.ts'
import { RequestCounter, type RequestSelector } from './request-counter.ts'
import type { RunPhase } from './run-phase.ts'

export class PausePoint {
  private readonly selector: RequestSelector | undefined
  private readonly requestCounter: RequestCounter
  private isPassed = false

  constructor(selector: RequestSelector | undefined, runPhase: RunPhase) {
    this.selector = selector
    this.requestCounter = new RequestCounter(runPhase)
  }

  follow(
    request: AccountRequest,
    send: () => Promise<HttpResponse>,
    userPause: UserPause,
  ): Promise<HttpResponse> {
    return this.requestCounter.follow(request, () => {
      if (
        !this.isPassed &&
        this.selector !== undefined &&
        this.requestCounter.isAt(this.selector)
      ) {
        this.isPassed = true
        userPause.request()
      }
      return send()
    })
  }
}
