import { parseArgs } from 'node:util'

import { migrationPlan } from '../../src/engine/migration-plan.ts'
import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import type { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import { CHANGE_OPTIONS, type ChangeValues, destinationChanges } from './destination-changes.ts'
import { destinationLines, libraryLines, type MigrationJob } from './migrate-report.ts'
import { runJobs } from './migration-jobs.ts'
import { READING_OPTIONS, type ReadingOptions, readingOptions } from './reading-options.ts'
import { selectionFrom } from './selection-option.ts'
import { simulatedSnapshot } from './simulated-snapshot.ts'
import { type Print, simulatedSpotify } from './simulated-spotify.ts'

const SHOWN_LIBRARY = 'library'

interface MigrateOptions {
  readonly readingOptions: ReadingOptions
  readonly selections: readonly string[]
  readonly changeValues: ChangeValues
  readonly shownName: string | undefined
}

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
    shownName: values['show-destination'],
  }
}

function prepareDestination(
  fakeSpotify: FakeSpotify,
  jobs: readonly MigrationJob[],
  { changeValues }: MigrateOptions,
): void {
  const playlists = jobs.flatMap((job) => job.playlists)
  const copiedPlaylists = playlists.filter((playlist) => playlist.kind === 'to-copy')
  for (const { playlistName, entriesChange } of destinationChanges(changeValues, copiedPlaylists)) {
    fakeSpotify.changeBeforeReadBack(playlistName, entriesChange)
  }
}

function shownLines(
  shownName: string,
  fakeSpotify: FakeSpotify,
  snapshot: SourceSnapshot,
): readonly string[] {
  return shownName === SHOWN_LIBRARY
    ? libraryLines(snapshot, fakeSpotify.destinationLibraryUris())
    : destinationLines(fakeSpotify.destinationPlaylists(), shownName)
}

export async function migrateReport(commandLine: readonly string[]): Promise<string> {
  const options = migrateOptions(commandLine)
  const { selections, shownName } = options
  const lines: string[] = []
  const print: Print = (line) => lines.push(line)
  const spotify = simulatedSpotify(options.readingOptions, print)
  const snapshot = await simulatedSnapshot(spotify.httpClient, print)
  const jobs = selections.map((text) =>
    migrationPlan(snapshot, selectionFrom(text, snapshot.playlists)),
  )
  prepareDestination(spotify.fakeSpotify, jobs, options)
  await runJobs({ jobs, likedOrder: 'fast' }, spotify, print)
  if (shownName !== undefined) {
    lines.push(...shownLines(shownName, spotify.fakeSpotify, snapshot))
  }
  return lines.join('\n')
}
