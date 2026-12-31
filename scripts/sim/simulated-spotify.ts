import { demoAccount } from '../../src/fake/demo-account.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import { FakeTokenEndpoint } from '../../src/fake/fake-token-endpoint.ts'
import { FakeTokens } from '../../src/fake/fake-tokens.ts'
import { TokenCheckingHttpClient } from '../../src/fake/token-checking-http-client.ts'
import type { Clock } from '../../src/spotify/clock.ts'
import type { FormClient } from '../../src/spotify/form-client.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { PacedHttpClient } from '../../src/spotify/paced-http-client.ts'
import { ExpiringHttpClient } from './expiring-http-client.ts'
import { FailingFormClient } from './failing-form-client.ts'
import { FailingHttpClient } from './failing-http-client.ts'
import { LoggingFormClient } from './logging-form-client.ts'
import { LoggingHttpClient } from './logging-http-client.ts'
import type { ReadingOptions } from './reading-options.ts'
import { RefusingHttpClient } from './refusing-http-client.ts'
import type { RunOptions } from './run-options.ts'
import { RunPhase } from './run-phase.ts'
import { SimulatedClock } from './simulated-clock.ts'
import type { TokenOptions } from './token-options.ts'

export type Print = (line: string) => void

export interface SimulatedSpotify {
  readonly fakeSpotify: FakeSpotify
  readonly fakeTokens: FakeTokens
  readonly httpClient: HttpClient
  readonly formClient: FormClient
  readonly clock: Clock
  readonly runPhase: RunPhase
}

type AnsweringParts = Pick<SimulatedSpotify, 'fakeSpotify' | 'fakeTokens' | 'runPhase'>

function demoSpotify(options: ReadingOptions): FakeSpotify {
  const { changingPlaylistName, changes, refusedRead } = options
  const fakeSpotify = new FakeSpotify(demoAccount())
  if (changingPlaylistName !== undefined) {
    fakeSpotify.changeDuringReads(changingPlaylistName, changes)
  }
  if (refusedRead !== undefined) {
    fakeSpotify.refuseReads(refusedRead.path, refusedRead.status)
  }
  return fakeSpotify
}

function answeringHttpClient(
  { fakeSpotify, fakeTokens, runPhase }: AnsweringParts,
  { errorOptions, tokenOptions }: RunOptions,
): HttpClient {
  const { injectedError } = errorOptions
  const { expirySelectors, refusedRole } = tokenOptions
  const checkingHttpClient = new TokenCheckingHttpClient(fakeSpotify, fakeTokens)
  const failingHttpClient =
    injectedError === undefined
      ? checkingHttpClient
      : new FailingHttpClient(checkingHttpClient, injectedError, runPhase)
  const expiringHttpClient = new ExpiringHttpClient(failingHttpClient, fakeTokens, {
    expirySelectors,
    runPhase,
  })
  return refusedRole === undefined
    ? expiringHttpClient
    : new RefusingHttpClient(expiringHttpClient, fakeTokens, refusedRole)
}

function answeringFormClient(fakeTokens: FakeTokens, { refreshError }: TokenOptions): FormClient {
  const tokenEndpoint = new FakeTokenEndpoint(fakeTokens)
  return refreshError === undefined
    ? tokenEndpoint
    : new FailingFormClient(tokenEndpoint, refreshError)
}

export function simulatedSpotify(options: RunOptions, print: Print): SimulatedSpotify {
  const { readingOptions, errorOptions, tokenOptions } = options
  const clock = new SimulatedClock()
  const fakeSpotify = demoSpotify(readingOptions)
  const fakeTokens = new FakeTokens(clock, tokenOptions.refreshTokenUse)
  const runPhase = new RunPhase()
  const httpClient = answeringHttpClient({ fakeSpotify, fakeTokens, runPhase }, options)
  const formClient = answeringFormClient(fakeTokens, tokenOptions)
  const { logsRequests } = readingOptions
  const requestLog = { fakeTokens, clock, print }
  return {
    fakeSpotify,
    fakeTokens,
    httpClient: new PacedHttpClient(
      logsRequests ? new LoggingHttpClient(httpClient, requestLog, runPhase) : httpClient,
      clock,
      errorOptions.gapMilliseconds,
    ),
    formClient: logsRequests ? new LoggingFormClient(formClient, requestLog) : formClient,
    clock,
    runPhase,
  }
}
