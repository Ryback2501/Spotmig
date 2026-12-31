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
  readonly shownPlaylist: string | undefined
  readonly logsRequests: boolean
  readonly changingPlaylist: string | undefined
  readonly changes: number
  readonly lastRequest: number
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
    shownPlaylist: values.show,
    logsRequests: values['log-requests'],
    changingPlaylist: values['change-during-read'],
    changes: wholeNumber(values.changes, '--changes'),
    lastRequest: interruptAt === undefined ? Infinity : wholeNumber(interruptAt, '--interrupt-at'),
  }
}

function changingSpotify({ changingPlaylist, changes }: SnapshotOptions): FakeSpotify {
  const spotify = new FakeSpotify(demoAccount())
  if (changingPlaylist !== undefined) {
    spotify.changeDuringReads(changingPlaylist, changes)
  }
  return spotify
}

async function takeSnapshot(httpClient: HttpClient, storage: SnapshotStorage): Promise<void> {
  const client = new SourceClient(httpClient, demoAccount().accessToken)
  await new PlaylistSnapshot(client, storage).take()
}

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const options = snapshotOptions(commandLine)
  const lines: string[] = []
  const print = (line: string): void => {
    lines.push(line)
  }
  const clock = new SimulatedClock()
  const spotify = changingSpotify(options)
  const httpClient = new PacedHttpClient(
    options.logsRequests ? new LoggingHttpClient(spotify, clock, print) : spotify,
    clock,
    REQUEST_GAP_MILLISECONDS,
  )
  const storage = new MemorySnapshotStorage()
  try {
    await takeSnapshot(new InterruptingHttpClient(httpClient, options.lastRequest), storage)
  } catch (error) {
    if (!(error instanceof SimulatedInterruption)) {
      throw error
    }
    print(`${error.message}: a fresh engine continues`)
    await takeSnapshot(httpClient, storage)
  }
  const playlists = await snapshotPlaylists(storage)
  const { shownPlaylist } = options
  const snapshotLines =
    shownPlaylist === undefined ? summaryLines(playlists) : entryLines(playlists, shownPlaylist)
  return [...lines, ...snapshotLines].join('\n')
}
