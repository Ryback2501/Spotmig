import { parseArgs } from 'node:util'

import { migrationPlan } from '../../src/engine/migration-plan.ts'
import { PlaylistMigration } from '../../src/engine/playlist-migration.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import { DestinationClient } from '../../src/spotify/destination-client.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { MemoryMigrationStorage } from '../../src/storage/memory-migration-storage.ts'
import { CHANGE_OPTIONS, type ChangeValues, destinationChanges } from './destination-changes.ts'
import { destinationLines, jobLines } from './migrate-report.ts'
import { READING_OPTIONS, type ReadingOptions, readingOptions } from './reading-options.ts'
import { selectionFrom } from './selection-option.ts'
import { simulatedSnapshot } from './simulated-snapshot.ts'
import { type Print, simulatedSpotify } from './simulated-spotify.ts'

interface MigrateOptions {
  readonly readingOptions: ReadingOptions
  readonly selections: readonly string[]
  readonly changeValues: ChangeValues
  readonly shownPlaylistName: string | undefined
}

type PlaylistJob = readonly SnapshotPlaylist[]

function migrateOptions(commandLine: readonly string[]): MigrateOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: {
      ...READING_OPTIONS,
      ...CHANGE_OPTIONS,
      select: { type: 'string', default: 'all' },
      'then-select': { type: 'string' },
      'show-destination': { type: 'string' },
    },
  })
  const { select, 'then-select': laterSelect } = values
  return {
    readingOptions: readingOptions(values),
    selections: laterSelect === undefined ? [select] : [select, laterSelect],
    changeValues: values,
    shownPlaylistName: values['show-destination'],
  }
}

async function runJobs(
  jobs: readonly PlaylistJob[],
  httpClient: HttpClient,
  print: Print,
): Promise<void> {
  const destinationClient = new DestinationClient(httpClient, demoDestination().accessToken)
  const migrationStorage = new MemoryMigrationStorage()
  const playlistMigration = new PlaylistMigration(destinationClient, migrationStorage)
  for (const playlists of jobs) {
    const earlierIds = await migrationStorage.processedPlaylistIds()
    await playlistMigration.run(playlists)
    const processedIds = await migrationStorage.processedPlaylistIds()
    const newIds = processedIds.filter((id) => !earlierIds.includes(id))
    const verifications = await Promise.all(
      newIds.map(async (id) => [id, await migrationStorage.playlistVerification(id)] as const),
    )
    jobLines(playlists, new Map(verifications)).forEach(print)
  }
}

export async function migrateReport(commandLine: readonly string[]): Promise<string> {
  const { readingOptions, selections, changeValues, shownPlaylistName } =
    migrateOptions(commandLine)
  const lines: string[] = []
  const print: Print = (line) => lines.push(line)
  const { fakeSpotify, httpClient } = simulatedSpotify(readingOptions, print)
  const snapshot = await simulatedSnapshot(httpClient, print)
  const jobs = selections.map(
    (text) => migrationPlan(snapshot, selectionFrom(text, snapshot.playlists)).playlists,
  )
  const copiedPlaylists = jobs.flat().filter((playlist) => playlist.kind === 'to-copy')
  for (const { playlistName, entriesChange } of destinationChanges(changeValues, copiedPlaylists)) {
    fakeSpotify.changeBeforeReadBack(playlistName, entriesChange)
  }
  await runJobs(jobs, httpClient, print)
  if (shownPlaylistName !== undefined) {
    lines.push(...destinationLines(fakeSpotify.destinationPlaylists(), shownPlaylistName))
  }
  return lines.join('\n')
}
