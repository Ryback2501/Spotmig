import { demoAccount } from '../../src/fake/demo-account.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import type { JobStorage } from '../../src/engine/job-storage.ts'
import type { Clock } from '../../src/spotify/clock.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { PacedHttpClient } from '../../src/spotify/paced-http-client.ts'
import { RetryingHttpClient } from '../../src/spotify/retrying-http-client.ts'
import { StoredWait } from '../../src/spotify/stored-wait.ts'
import type { ErrorOptions } from './error-options.ts'
import { FailingHttpClient } from './failing-http-client.ts'
import { LoggingHttpClient } from './logging-http-client.ts'
import type { ReadingOptions } from './reading-options.ts'
import { seededRandom } from './seeded-random.ts'
import { SimulatedClock } from './simulated-clock.ts'

export type Print = (line: string) => void

export interface SimulatedSpotify {
  readonly fakeSpotify: FakeSpotify
  readonly httpClient: HttpClient
  readonly clock: Clock
}

export interface SimulatedRun {
  readonly spotify: SimulatedSpotify
  readonly jobStorage: JobStorage
  readonly print: Print
}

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

export function simulatedSpotify(
  options: ReadingOptions,
  { injectedError, gapMilliseconds }: ErrorOptions,
  print: Print,
): SimulatedSpotify {
  const clock = new SimulatedClock()
  const fakeSpotify = demoSpotify(options)
  const answeringHttpClient =
    injectedError === undefined ? fakeSpotify : new FailingHttpClient(fakeSpotify, injectedError)
  const httpClient = options.logsRequests
    ? new LoggingHttpClient(answeringHttpClient, clock, print)
    : answeringHttpClient
  return {
    fakeSpotify,
    httpClient: new PacedHttpClient(httpClient, clock, gapMilliseconds),
    clock,
  }
}

export function engineHttpClient(
  { spotify, jobStorage }: SimulatedRun,
  waitClock = spotify.clock,
): HttpClient {
  return new RetryingHttpClient(
    spotify.httpClient,
    new StoredWait(waitClock, jobStorage),
    seededRandom(),
  )
}
