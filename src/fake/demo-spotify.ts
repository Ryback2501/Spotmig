import type { Clock } from '../spotify/clock.ts'
import type { FormClient } from '../spotify/form-client.ts'
import type { HttpClient } from '../spotify/http-client.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens } from '../spotify/token-storage.ts'
import { DelayedHttpClient } from './delayed-http-client.ts'
import { demoAccount } from './demo-account.ts'
import { demoDestination } from './demo-destination.ts'
import { type DemoProblem, requestProblem } from './demo-problems.ts'
import { largeDemoAccount } from './large-demo-account.ts'
import type { FakeAccount } from './fake-account.ts'
import { FakeSpotify } from './fake-spotify.ts'
import { FakeTokenEndpoint } from './fake-token-endpoint.ts'
import { FakeTokens } from './fake-tokens.ts'
import { ProblemCausingHttpClient } from './problem-causing-http-client.ts'
import { TokenCheckingHttpClient } from './token-checking-http-client.ts'

export const DEMO_CLIENT_ID = 'demo-client-id'
export const DEMO_LIBRARY_NAMES = ['large'] as const

type DemoLibraryName = (typeof DEMO_LIBRARY_NAMES)[number]

export interface DemoOptions {
  readonly problem: DemoProblem | null
  readonly libraryName: DemoLibraryName | null
}

interface DemoSource {
  readonly account: () => FakeAccount
  readonly changingPlaylistName: string
  readonly responseMilliseconds: number
  readonly requestGapMilliseconds: number
}

const USUAL_SOURCE: DemoSource = {
  account: demoAccount,
  changingPlaylistName: 'Focus',
  responseMilliseconds: 600,
  requestGapMilliseconds: 100,
}
const LARGE_SOURCE: DemoSource = {
  account: largeDemoAccount,
  changingPlaylistName: 'Everything',
  responseMilliseconds: 20,
  requestGapMilliseconds: 0,
}

function causeProblem(
  fakeSpotify: FakeSpotify,
  problem: DemoProblem | null,
  { changingPlaylistName }: DemoSource,
): void {
  if (problem === 'changing') {
    fakeSpotify.changeDuringReads(changingPlaylistName, Infinity)
  }
  if (problem === 'unavailable') {
    fakeSpotify.refuseReads('/me/shows', 403)
  }
}

export class DemoSpotify {
  readonly httpClient: HttpClient
  readonly formClient: FormClient
  readonly requestGapMilliseconds: number
  private readonly fakeTokens: FakeTokens
  private readonly problemCausingHttpClient: ProblemCausingHttpClient
  private readonly accountTokenByRole: Readonly<Record<Role, string>>

  constructor(clock: Clock, { problem, libraryName }: DemoOptions) {
    const demoSource = libraryName === 'large' ? LARGE_SOURCE : USUAL_SOURCE
    const source = demoSource.account()
    const destination = problem === 'same-account' ? source : demoDestination()
    this.accountTokenByRole = {
      SOURCE: source.accessToken,
      DESTINATION: destination.accessToken,
    }
    this.requestGapMilliseconds = demoSource.requestGapMilliseconds
    this.fakeTokens = new FakeTokens(clock, 'rotated')
    this.formClient = new FakeTokenEndpoint(this.fakeTokens)
    const fakeSpotify = new FakeSpotify(source)
    causeProblem(fakeSpotify, problem, demoSource)
    this.problemCausingHttpClient = new ProblemCausingHttpClient(
      fakeSpotify,
      requestProblem(problem, this.fakeTokens),
    )
    this.httpClient = new DelayedHttpClient(
      new TokenCheckingHttpClient(this.problemCausingHttpClient, this.fakeTokens),
      clock,
      demoSource.responseMilliseconds,
    )
  }

  signIn(role: Role): AccountTokens {
    return this.fakeTokens.signIn(role, this.accountTokenByRole[role])
  }

  endProblem(): void {
    this.problemCausingHttpClient.endProblem()
  }
}
