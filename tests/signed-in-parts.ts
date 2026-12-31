import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import type { FormClient, FormRequest } from '../src/spotify/form-client.ts'
import type { HttpResponse } from '../src/spotify/http-client.ts'
import { RequestRetries } from '../src/spotify/request-retries.ts'
import { SignedInAccount } from '../src/spotify/signed-in-account.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { TokenRefresh } from '../src/spotify/token-refresh.ts'
import type { AccountTokens } from '../src/spotify/token-storage.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemoryTokenStorage } from '../src/storage/memory-token-storage.ts'

export const FIRST_TOKENS: AccountTokens = {
  accessToken: 'access-1',
  expiresAt: 3_600_000,
  refreshToken: 'refresh-1',
}

export const REFRESHED: HttpResponse = {
  status: 200,
  body: { access_token: 'access-2', token_type: 'Bearer', expires_in: 3600 },
}

export const INVALID_GRANT: HttpResponse = { status: 400, body: { error: 'invalid_grant' } }

class ScriptedFormClient implements FormClient {
  readonly requests: FormRequest[] = []
  readonly sentAt: number[] = []
  private readonly clock: SimulatedClock
  private readonly outcomes: readonly (HttpResponse | Error)[]

  constructor(clock: SimulatedClock, outcomes: readonly (HttpResponse | Error)[]) {
    this.clock = clock
    this.outcomes = outcomes
  }

  post(request: FormRequest): Promise<HttpResponse> {
    const outcome = this.outcomes[this.requests.length] ?? REFRESHED
    this.requests.push(request)
    this.sentAt.push(this.clock.now())
    return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome)
  }
}

export function signedInParts(
  refreshOutcomes: readonly (HttpResponse | Error)[],
  tokens: AccountTokens | null = FIRST_TOKENS,
) {
  const clock = new SimulatedClock()
  const jobStorage = new MemoryJobStorage()
  const storedWait = new StoredWait(clock, jobStorage)
  const formClient = new ScriptedFormClient(clock, refreshOutcomes)
  const tokenStorage = new MemoryTokenStorage('DESTINATION', tokens)
  const requestRetries = new RequestRetries(storedWait, () => 0.5)
  const tokenRefresh = new TokenRefresh(formClient, 'my-client-id', requestRetries)
  const signedInAccount = new SignedInAccount(tokenStorage, tokenRefresh, clock)
  return { clock, jobStorage, storedWait, formClient, tokenStorage, signedInAccount }
}
