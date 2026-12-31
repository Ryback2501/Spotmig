import { sourceSnapshot, takeSourceSnapshot } from '../../src/engine/source-snapshot.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { PacedHttpClient } from '../../src/spotify/paced-http-client.ts'
import { SourceClient } from '../../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { InterruptingHttpClient, SimulatedInterruption } from './interrupting-http-client.ts'
import { LoggingHttpClient } from './logging-http-client.ts'
import { SimulatedClock } from './simulated-clock.ts'
import { exportSnapshot } from './snapshot-export.ts'
import { snapshotOptions, type SnapshotOptions } from './snapshot-options.ts'
import { entryLines, summaryLines } from './snapshot-report.ts'

const REQUEST_GAP_MILLISECONDS = 100

type Print = (line: string) => void

function simulatedSpotify(options: SnapshotOptions): FakeSpotify {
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

function simulatedHttpClient(options: SnapshotOptions, print: Print): HttpClient {
  const clock = new SimulatedClock()
  const fakeSpotify = simulatedSpotify(options)
  const httpClient = options.logsRequests
    ? new LoggingHttpClient(fakeSpotify, clock, print)
    : fakeSpotify
  return new PacedHttpClient(httpClient, clock, REQUEST_GAP_MILLISECONDS)
}

async function storageWithSnapshot(
  options: SnapshotOptions,
  print: Print,
): Promise<MemorySnapshotStorage> {
  const { accessToken } = demoAccount()
  const httpClient = simulatedHttpClient(options, print)
  const interruptingHttpClient = new InterruptingHttpClient(httpClient, options.lastRequestNumber)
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
  return snapshotStorage
}

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const options = snapshotOptions(commandLine)
  const { shownPlaylistName, exportFile } = options
  const lines: string[] = []
  const snapshotStorage = await storageWithSnapshot(options, (line) => lines.push(line))
  const snapshot = await sourceSnapshot(snapshotStorage)
  lines.push(
    ...(shownPlaylistName === undefined
      ? summaryLines(snapshot)
      : entryLines(snapshot.playlists, shownPlaylistName)),
  )
  if (exportFile !== undefined) {
    await exportSnapshot(snapshot, exportFile)
    lines.push(`Snapshot exported to ${exportFile}`)
  }
  return lines.join('\n')
}
