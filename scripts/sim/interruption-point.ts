import type { AccountRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import { RequestCounter, type RequestSelector } from './request-counter.ts'
import { selectorText } from './request-selector.ts'

export class SimulatedInterruption extends Error {
  override readonly name = 'SimulatedInterruption'
}

export class InterruptionPoint {
  private readonly selector: RequestSelector | undefined
  private readonly requestCounter = new RequestCounter()
  private isPassed = false

  constructor(selector: RequestSelector | undefined) {
    this.selector = selector
  }

  hasInterrupted(): boolean {
    return this.isPassed
  }

  async follow(request: AccountRequest, send: () => Promise<HttpResponse>): Promise<HttpResponse> {
    if (!this.isPassed && this.selector !== undefined && this.requestCounter.isAt(this.selector)) {
      this.isPassed = true
      throw new SimulatedInterruption(`Interrupted after request ${selectorText(this.selector)}`)
    }
    return this.requestCounter.follow(request, send)
  }
}
