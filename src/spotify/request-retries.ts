import { type HttpResponse, NetworkError } from './http-client.ts'
import { retryAfterMilliseconds, saysQuotaExhausted, saysRateLimit } from './rate-limit.ts'
import type { StoredWait } from './stored-wait.ts'

const MAXIMUM_ATTEMPTS = 5
const FIRST_WAIT_LIMIT_MILLISECONDS = 1000

export type RequestOutcome = HttpResponse | NetworkError

export function canWriteAgain(outcome: RequestOutcome): boolean {
  return (
    !(outcome instanceof NetworkError) && saysRateLimit(outcome) && !saysQuotaExhausted(outcome)
  )
}

export function canReadAgain(outcome: RequestOutcome): boolean {
  return outcome instanceof NetworkError || outcome.status >= 500 || canWriteAgain(outcome)
}

export class RequestRetries {
  private readonly storedWait: StoredWait
  private readonly random: () => number

  constructor(storedWait: StoredWait, random: () => number) {
    this.storedWait = storedWait
    this.random = random
  }

  async send(
    attempt: () => Promise<HttpResponse>,
    canSendAgain: (outcome: RequestOutcome) => boolean,
  ): Promise<RequestOutcome> {
    for (let attemptNumber = 1; attemptNumber < MAXIMUM_ATTEMPTS; attemptNumber += 1) {
      const outcome = await this.sendAfterWait(attempt)
      if (!canSendAgain(outcome)) {
        return outcome
      }
      await this.storedWait.start(this.waitAfter(outcome, attemptNumber))
    }
    return this.sendAfterWait(attempt)
  }

  private async sendAfterWait(attempt: () => Promise<HttpResponse>): Promise<RequestOutcome> {
    await this.storedWait.waitOut()
    try {
      return await attempt()
    } catch (error) {
      if (error instanceof NetworkError) {
        return error
      }
      throw error
    }
  }

  private waitAfter(outcome: RequestOutcome, attemptNumber: number): number {
    const isRateLimit = !(outcome instanceof NetworkError) && saysRateLimit(outcome)
    const requestedWait = isRateLimit ? retryAfterMilliseconds(outcome) : null
    return requestedWait ?? this.randomWait(attemptNumber)
  }

  private randomWait(attemptNumber: number): number {
    return Math.round(this.random() * FIRST_WAIT_LIMIT_MILLISECONDS * 2 ** (attemptNumber - 1))
  }
}
