import type { AccountRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import { RequestCounter, type RequestSelector } from './request-counter.ts'
import { selectorText } from './request-selector.ts'

export type InterruptionMoment = 'not applied' | 'applied without a response' | 'stored'

export interface Interruption {
  readonly selector: RequestSelector
  readonly moment: InterruptionMoment
}

export class SimulatedInterruption extends Error {
  override readonly name = 'SimulatedInterruption'
}

export class InterruptionPoint {
  private readonly interruption: Interruption | undefined
  private readonly requestCounter = new RequestCounter()
  private isPassed = false

  constructor(interruption: Interruption | undefined) {
    this.interruption = interruption
  }

  hasInterrupted(): boolean {
    return this.isPassed
  }

  requestCount(): number {
    return this.requestCounter.requestNumber()
  }

  async follow(request: AccountRequest, send: () => Promise<HttpResponse>): Promise<HttpResponse> {
    this.interruptAt('stored')
    return this.requestCounter.follow(request, async () => {
      this.interruptAt('not applied')
      const response = await send()
      this.interruptAt('applied without a response')
      return response
    })
  }

  private interruptAt(moment: InterruptionMoment): void {
    if (this.isPassed || this.interruption?.moment !== moment) {
      return
    }
    const { selector } = this.interruption
    if (this.requestCounter.isAt(selector)) {
      this.isPassed = true
      throw new SimulatedInterruption(`Interrupted after request ${selectorText(selector)}`)
    }
  }
}
