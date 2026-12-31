import { Backoff, MAXIMUM_ATTEMPTS } from './backoff.ts'
import { type HttpResponse, NetworkError } from './http-client.ts'
import { retryAfterMilliseconds, saysQuotaExhausted, saysRateLimit } from './rate-limit.ts'
import type { StoredWait } from './stored-wait.ts'

export type RequestOutcome = HttpResponse | NetworkError

export function isUncertain(outcome: RequestOutcome): boolean {
  return outcome instanceof NetworkError || outcome.status >= 500
}

export function canWriteAgain(outcome: RequestOutcome): boolean {
  return (
    !(outcome instanceof NetworkError) && saysRateLimit(outcome) && !saysQuotaExhausted(outcome)
  )
}

export function canReadAgain(outcome: RequestOutcome): boolean {
  return isUncertain(outcome) || canWriteAgain(outcome)
}

export class RequestRetries {
  private readonly storedWait: StoredWait
  private readonly backoff: Backoff

  constructor(storedWait: StoredWait, random: () => number) {
    this.storedWait = storedWait
    this.backoff = new Backoff(storedWait, random)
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
      await this.startWait(outcome, attemptNumber)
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

  private startWait(outcome: RequestOutcome, attemptNumber: number): Promise<void> {
    const isRateLimit = !(outcome instanceof NetworkError) && saysRateLimit(outcome)
    const requestedWait = isRateLimit ? retryAfterMilliseconds(outcome) : null
    const reason = isRateLimit ? 'rate-limit' : 'connection-problem'
    return requestedWait === null
      ? this.backoff.start(attemptNumber, reason)
      : this.storedWait.start(requestedWait, reason)
  }
}
