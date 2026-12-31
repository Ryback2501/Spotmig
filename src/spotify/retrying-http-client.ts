import {
  type AccountHttpClient,
  type AccountRequest,
  type HttpMethod,
  type HttpResponse,
  NetworkError,
} from './http-client.ts'
import { retryAfterMilliseconds, saysQuotaExhausted, saysRateLimit } from './rate-limit.ts'
import type { StoredWait } from './stored-wait.ts'

const MAXIMUM_ATTEMPTS = 5
const FIRST_WAIT_LIMIT_MILLISECONDS = 1000

type Outcome = HttpResponse | NetworkError

function canSendAgain(method: HttpMethod, outcome: Outcome): boolean {
  if (outcome instanceof NetworkError || outcome.status >= 500) {
    return method === 'GET'
  }
  return saysRateLimit(outcome) && !saysQuotaExhausted(outcome)
}

function responseOf(outcome: Outcome): HttpResponse {
  if (outcome instanceof NetworkError) {
    throw outcome
  }
  return outcome
}

export class RetryingHttpClient implements AccountHttpClient {
  private readonly httpClient: AccountHttpClient
  private readonly storedWait: StoredWait
  private readonly random: () => number

  constructor(httpClient: AccountHttpClient, storedWait: StoredWait, random: () => number) {
    this.httpClient = httpClient
    this.storedWait = storedWait
    this.random = random
  }

  async send(request: AccountRequest): Promise<HttpResponse> {
    for (let attempt = 1; attempt < MAXIMUM_ATTEMPTS; attempt += 1) {
      const outcome = await this.sendAfterWait(request)
      if (!canSendAgain(request.method, outcome)) {
        return responseOf(outcome)
      }
      await this.storedWait.start(this.waitAfter(outcome, attempt))
    }
    return responseOf(await this.sendAfterWait(request))
  }

  private async sendAfterWait(request: AccountRequest): Promise<Outcome> {
    await this.storedWait.waitOut()
    try {
      return await this.httpClient.send(request)
    } catch (error) {
      if (error instanceof NetworkError) {
        return error
      }
      throw error
    }
  }

  private waitAfter(outcome: Outcome, attempt: number): number {
    const isRateLimit = !(outcome instanceof NetworkError) && saysRateLimit(outcome)
    const requestedWait = isRateLimit ? retryAfterMilliseconds(outcome) : null
    return requestedWait ?? this.randomWait(attempt)
  }

  private randomWait(attempt: number): number {
    return Math.round(this.random() * FIRST_WAIT_LIMIT_MILLISECONDS * 2 ** (attempt - 1))
  }
}
