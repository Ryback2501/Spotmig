import { demoAccount } from '../../src/fake/demo-account.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import type { Clock } from '../../src/spotify/clock.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { PacedHttpClient } from '../../src/spotify/paced-http-client.ts'
import { LoggingHttpClient } from './logging-http-client.ts'
import type { ReadingOptions } from './reading-options.ts'
import { SimulatedClock } from './simulated-clock.ts'

const REQUEST_GAP_MILLISECONDS = 100

export type Print = (line: string) => void

export interface SimulatedSpotify {
  readonly fakeSpotify: FakeSpotify
  readonly httpClient: HttpClient
  readonly clock: Clock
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

export function simulatedSpotify(options: ReadingOptions, print: Print): SimulatedSpotify {
  const clock = new SimulatedClock()
  const fakeSpotify = demoSpotify(options)
  const httpClient = options.logsRequests
    ? new LoggingHttpClient(fakeSpotify, clock, print)
    : fakeSpotify
  return {
    fakeSpotify,
    httpClient: new PacedHttpClient(httpClient, clock, REQUEST_GAP_MILLISECONDS),
    clock,
  }
}
