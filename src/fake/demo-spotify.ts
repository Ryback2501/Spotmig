import type { Clock } from '../spotify/clock.ts'
import type { FormClient } from '../spotify/form-client.ts'
import type { HttpClient } from '../spotify/http-client.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens } from '../spotify/token-storage.ts'
import { DelayedHttpClient } from './delayed-http-client.ts'
import { demoAccount } from './demo-account.ts'
import { demoDestination } from './demo-destination.ts'
import type { FakeAccount } from './fake-account.ts'
import { FakeSpotify } from './fake-spotify.ts'
import { FakeTokenEndpoint } from './fake-token-endpoint.ts'
import { FakeTokens } from './fake-tokens.ts'
import { TokenCheckingHttpClient } from './token-checking-http-client.ts'

export const DEMO_CLIENT_ID = 'demo-client-id'
export const DEMO_PROBLEMS = ['same-account', 'changing', 'unavailable'] as const

export type DemoProblem = (typeof DEMO_PROBLEMS)[number]

const RESPONSE_MILLISECONDS = 600

function demoFakeSpotify(source: FakeAccount, problem: DemoProblem | null): FakeSpotify {
  const fakeSpotify = new FakeSpotify(source)
  if (problem === 'changing') {
    fakeSpotify.changeDuringReads('Focus', Infinity)
  }
  if (problem === 'unavailable') {
    fakeSpotify.refuseReads('/me/shows', 403)
  }
  return fakeSpotify
}

export class DemoSpotify {
  readonly httpClient: HttpClient
  readonly formClient: FormClient
  private readonly fakeTokens: FakeTokens
  private readonly accountTokenByRole: Readonly<Record<Role, string>>

  constructor(clock: Clock, problem: DemoProblem | null) {
    const source = demoAccount()
    const destination = problem === 'same-account' ? source : demoDestination()
    this.accountTokenByRole = {
      SOURCE: source.accessToken,
      DESTINATION: destination.accessToken,
    }
    this.fakeTokens = new FakeTokens(clock, 'rotated')
    this.formClient = new FakeTokenEndpoint(this.fakeTokens)
    this.httpClient = new DelayedHttpClient(
      new TokenCheckingHttpClient(demoFakeSpotify(source, problem), this.fakeTokens),
      clock,
      RESPONSE_MILLISECONDS,
    )
  }

  signIn(role: Role): AccountTokens {
    return this.fakeTokens.signIn(role, this.accountTokenByRole[role])
  }
}
