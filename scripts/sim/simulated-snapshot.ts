import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { PacedHttpClient } from '../../src/spotify/paced-http-client.ts'
import { SourceClient } from '../../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { InterruptingHttpClient, SimulatedInterruption } from './interrupting-http-client.ts'
import { LoggingHttpClient } from './logging-http-client.ts'
import type { ReadingOptions } from './reading-options.ts'
import { SimulatedClock } from './simulated-clock.ts'

const REQUEST_GAP_MILLISECONDS = 100

export type Print = (line: string) => void

function simulatedSpotify(options: ReadingOptions): FakeSpotify {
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

function simulatedHttpClient(options: ReadingOptions, print: Print): HttpClient {
  const clock = new SimulatedClock()
  const fakeSpotify = simulatedSpotify(options)
  const httpClient = options.logsRequests
    ? new LoggingHttpClient(fakeSpotify, clock, print)
    : fakeSpotify
  return new PacedHttpClient(httpClient, clock, REQUEST_GAP_MILLISECONDS)
}

export async function simulatedSnapshot(
  options: ReadingOptions,
  print: Print,
  lastRequestNumber = Infinity,
): Promise<SourceSnapshot> {
  const { accessToken } = demoAccount()
  const httpClient = simulatedHttpClient(options, print)
  const interruptingHttpClient = new InterruptingHttpClient(httpClient, lastRequestNumber)
  const snapshotStorage = new MemorySnapshotStorage()
  try {
    await takeSourceSnapshot(new SourceClient(interruptingHttpClient, accessToken), snapshotStorage)
  } catch (error) {
    if (!(error instanceof SimulatedInterruption)) {
      throw error
    }
    print(`${error.message}: a fresh engine continues`)
    await takeSourceSnapshot(new SourceClient(httpClient, accessToken), snapshotStorage)
  }
  return sourceSnapshot(snapshotStorage)
}
