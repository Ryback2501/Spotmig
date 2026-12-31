import { parseArgs } from 'node:util'

import { PlaylistSnapshot } from '../../src/engine/playlist-snapshot.ts'
import { snapshotPlaylists } from '../../src/engine/snapshot-playlists.ts'
import type { SnapshotStorage } from '../../src/engine/snapshot-storage.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { PacedHttpClient } from '../../src/spotify/paced-http-client.ts'
import { SourceClient } from '../../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { InterruptingHttpClient, SimulatedInterruption } from './interrupting-http-client.ts'
import { LoggingHttpClient } from './logging-http-client.ts'
import { SimulatedClock } from './simulated-clock.ts'
import { entryLines, summaryLines } from './snapshot-report.ts'

const REQUEST_GAP_MILLISECONDS = 100

interface SnapshotOptions {
  readonly shownPlaylistName: string | undefined
  readonly logsRequests: boolean
  readonly changingPlaylistName: string | undefined
  readonly changes: number
  readonly lastRequestNumber: number
}

function wholeNumber(text: string, optionName: string): number {
  if (!/^[1-9]\d*$/.test(text)) {
    throw new Error(`${optionName} needs a whole number from 1, not "${text}"`)
  }
  return Number(text)
}

function snapshotOptions(commandLine: readonly string[]): SnapshotOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: {
      show: { type: 'string' },
      'log-requests': { type: 'boolean', default: false },
      'change-during-read': { type: 'string' },
      changes: { type: 'string', default: '1' },
      'interrupt-at': { type: 'string' },
    },
  })
  const interruptAt = values['interrupt-at']
  return {
    shownPlaylistName: values.show,
    logsRequests: values['log-requests'],
    changingPlaylistName: values['change-during-read'],
    changes: wholeNumber(values.changes, '--changes'),
    lastRequestNumber:
      interruptAt === undefined ? Infinity : wholeNumber(interruptAt, '--interrupt-at'),
  }
}

function changingSpotify({ changingPlaylistName, changes }: SnapshotOptions): FakeSpotify {
  const fakeSpotify = new FakeSpotify(demoAccount())
  if (changingPlaylistName !== undefined) {
    fakeSpotify.changeDuringReads(changingPlaylistName, changes)
  }
  return fakeSpotify
}

async function takeSnapshot(
  httpClient: HttpClient,
  snapshotStorage: SnapshotStorage,
): Promise<void> {
  const sourceClient = new SourceClient(httpClient, demoAccount().accessToken)
  await new PlaylistSnapshot(sourceClient, snapshotStorage).take()
}

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const options = snapshotOptions(commandLine)
  const lines: string[] = []
  const print = (line: string): void => {
    lines.push(line)
  }
  const clock = new SimulatedClock()
  const fakeSpotify = changingSpotify(options)
  const httpClient = new PacedHttpClient(
    options.logsRequests ? new LoggingHttpClient(fakeSpotify, clock, print) : fakeSpotify,
    clock,
    REQUEST_GAP_MILLISECONDS,
  )
  const snapshotStorage = new MemorySnapshotStorage()
  try {
    await takeSnapshot(
      new InterruptingHttpClient(httpClient, options.lastRequestNumber),
      snapshotStorage,
    )
  } catch (error) {
    if (!(error instanceof SimulatedInterruption)) {
      throw error
    }
    print(`${error.message}: a fresh engine continues`)
    await takeSnapshot(httpClient, snapshotStorage)
  }
  const playlists = await snapshotPlaylists(snapshotStorage)
  const { shownPlaylistName } = options
  const snapshotLines =
    shownPlaylistName === undefined
      ? summaryLines(playlists)
      : entryLines(playlists, shownPlaylistName)
  return [...lines, ...snapshotLines].join('\n')
}
