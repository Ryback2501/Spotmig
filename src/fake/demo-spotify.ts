import type { Clock } from '../spotify/clock.ts'
import type { FormClient } from '../spotify/form-client.ts'
import type { HttpClient } from '../spotify/http-client.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens } from '../spotify/token-storage.ts'
import { DelayedHttpClient } from './delayed-http-client.ts'
import { demoAccount } from './demo-account.ts'
import { demoDestination } from './demo-destination.ts'
import { largeDemoAccount } from './large-demo-account.ts'
import type { FakeAccount } from './fake-account.ts'
import { FakeSpotify } from './fake-spotify.ts'
import { FakeTokenEndpoint } from './fake-token-endpoint.ts'
import { FakeTokens } from './fake-tokens.ts'
import { TokenCheckingHttpClient } from './token-checking-http-client.ts'

export const DEMO_CLIENT_ID = 'demo-client-id'
export const DEMO_PROBLEMS = ['same-account', 'changing', 'unavailable'] as const

export const DEMO_LIBRARY_NAMES = ['large'] as const

export type DemoProblem = (typeof DEMO_PROBLEMS)[number]
export type DemoLibraryName = (typeof DEMO_LIBRARY_NAMES)[number]

export interface DemoOptions {
  readonly problem: DemoProblem | null
  readonly libraryName: DemoLibraryName | null
}

const USUAL_PACE = { responseMilliseconds: 600, requestGapMilliseconds: 100 }
const LARGE_LIBRARY_PACE = { responseMilliseconds: 20, requestGapMilliseconds: 0 }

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
  readonly requestGapMilliseconds: number
  private readonly fakeTokens: FakeTokens
  private readonly accountTokenByRole: Readonly<Record<Role, string>>

  constructor(clock: Clock, { problem, libraryName }: DemoOptions) {
    const isLarge = libraryName === 'large'
    const source = isLarge ? largeDemoAccount() : demoAccount()
    const { responseMilliseconds, requestGapMilliseconds } = isLarge
      ? LARGE_LIBRARY_PACE
      : USUAL_PACE
    const destination = problem === 'same-account' ? source : demoDestination()
    this.accountTokenByRole = {
      SOURCE: source.accessToken,
      DESTINATION: destination.accessToken,
    }
    this.requestGapMilliseconds = requestGapMilliseconds
    this.fakeTokens = new FakeTokens(clock, 'rotated')
    this.formClient = new FakeTokenEndpoint(this.fakeTokens)
    this.httpClient = new DelayedHttpClient(
      new TokenCheckingHttpClient(demoFakeSpotify(source, problem), this.fakeTokens),
      clock,
      responseMilliseconds,
    )
  }

  signIn(role: Role): AccountTokens {
    return this.fakeTokens.signIn(role, this.accountTokenByRole[role])
  }
}
