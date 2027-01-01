import type { Clock } from '../spotify/clock.ts'
import type { FormClient } from '../spotify/form-client.ts'
import type { HttpClient } from '../spotify/http-client.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens } from '../spotify/token-storage.ts'
import { DelayedHttpClient } from './delayed-http-client.ts'
import { demoAccount } from './demo-account.ts'
import { demoDestination } from './demo-destination.ts'
import type { DemoProblem } from './demo-problems.ts'
import { DemoServer, type DemoServerSettings } from './demo-server.ts'
import { type DemoHistory, type DemoStorage, NO_HISTORY } from './demo-storage.ts'
import { largeDemoAccount } from './large-demo-account.ts'
import type { FakeAccount } from './fake-account.ts'
import { FakeTokenEndpoint } from './fake-token-endpoint.ts'
import { FakeTokens } from './fake-tokens.ts'
import { TokenCheckingHttpClient } from './token-checking-http-client.ts'

export const DEMO_CLIENT_ID = 'demo-client-id'
export const DEMO_LIBRARY_NAMES = ['large'] as const

type DemoLibraryName = (typeof DEMO_LIBRARY_NAMES)[number]

export interface DemoOptions {
  readonly problem: DemoProblem | null
  readonly libraryName: DemoLibraryName | null
}

interface KeptDemo {
  readonly demoStorage: DemoStorage
  readonly history: DemoHistory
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

export class DemoSpotify {
  readonly httpClient: HttpClient
  readonly formClient: FormClient
  readonly requestGapMilliseconds: number
  private readonly fakeTokens: FakeTokens
  private readonly serverSettings: DemoServerSettings
  private demoServer: DemoServer
  private readonly accountByRole: Readonly<Record<Role, FakeAccount>>

  constructor(
    clock: Clock,
    { problem, libraryName }: DemoOptions,
    { demoStorage, history }: KeptDemo,
  ) {
    const demoSource = libraryName === 'large' ? LARGE_SOURCE : USUAL_SOURCE
    const source = demoSource.account()
    const destination = problem === 'same-account' ? source : demoDestination()
    this.accountByRole = { SOURCE: source, DESTINATION: destination }
    this.requestGapMilliseconds = demoSource.requestGapMilliseconds
    this.fakeTokens = new FakeTokens(clock, 'rotated')
    this.formClient = new FakeTokenEndpoint(this.fakeTokens)
    const { changingPlaylistName } = demoSource
    const { fakeTokens } = this
    this.serverSettings = { source, changingPlaylistName, problem, fakeTokens, demoStorage }
    this.demoServer = new DemoServer(this.serverSettings, history)
    const currentServer: HttpClient = { send: (request) => this.demoServer.send(request) }
    this.httpClient = new DelayedHttpClient(
      new TokenCheckingHttpClient(currentServer, this.fakeTokens),
      clock,
      demoSource.responseMilliseconds,
    )
  }

  signIn(role: Role): AccountTokens {
    return this.fakeTokens.signIn(role, this.accountByRole[role].accessToken)
  }

  keptTokens(role: Role): AccountTokens {
    const { accountId, userId, displayName } = this.accountByRole[role]
    return { ...this.signIn(role), accountIds: { accountId, userId }, displayName }
  }

  startAfresh(): void {
    this.demoServer = new DemoServer(this.serverSettings, NO_HISTORY)
  }

  acceptRefusedItems(): void {
    this.demoServer.acceptRefusedItems()
  }

  endProblem(): void {
    this.demoServer.endProblem()
  }

  loseAnswer(): void {
    this.demoServer.loseAnswer()
  }
}
