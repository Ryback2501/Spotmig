import { parseArgs } from 'node:util'

import type { LikedOrder } from '../../src/engine/library-migration.ts'
import { migrationPlan } from '../../src/engine/migration-plan.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import type { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import { MemoryJobStorage } from '../../src/storage/memory-job-storage.ts'
import { CHANGE_OPTIONS, type ChangeValues, destinationChanges } from './destination-changes.ts'
import { ERROR_OPTIONS, type ErrorOptions, errorOptions } from './error-options.ts'
import { LIBRARY_OPTIONS, likedOrderFrom, unsavedUrisFrom } from './library-options.ts'
import { destinationLines, libraryLines, type MigrationJob } from './migrate-report.ts'
import { runJobs } from './migration-jobs.ts'
import { outcomeLines } from './outcome-lines.ts'
import { READING_OPTIONS, type ReadingOptions, readingOptions } from './reading-options.ts'
import { selectionFrom } from './selection-option.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { type Print, type SimulatedRun, simulatedSpotify } from './simulated-spotify.ts'

const SHOWN_LIBRARY = 'library'

interface MigrateOptions {
  readonly readingOptions: ReadingOptions
  readonly errorOptions: ErrorOptions
  readonly selections: readonly string[]
  readonly likedOrder: LikedOrder
  readonly changeValues: ChangeValues
  readonly unsavedItemsText: string | undefined
  readonly shownName: string | undefined
}

function migrateOptions(commandLine: readonly string[]): MigrateOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: {
      ...READING_OPTIONS,
      ...ERROR_OPTIONS,
      ...CHANGE_OPTIONS,
      ...LIBRARY_OPTIONS,
      select: { type: 'string', default: 'all' },
      'then-select': { type: 'string' },
      'show-destination': { type: 'string' },
    },
  })
  const { select, 'then-select': laterSelect } = values
  return {
    readingOptions: readingOptions(values),
    errorOptions: errorOptions(values),
    selections: laterSelect === undefined ? [select] : [select, laterSelect],
    likedOrder: likedOrderFrom(values['liked-order']),
    changeValues: values,
    unsavedItemsText: values['not-in-destination'],
    shownName: values['show-destination'],
  }
}

function prepareDestination(
  fakeSpotify: FakeSpotify,
  jobs: readonly MigrationJob[],
  { changeValues, unsavedItemsText }: MigrateOptions,
): void {
  const playlists = jobs.flatMap((job) => job.playlists)
  const copiedPlaylists = playlists.filter((playlist) => playlist.kind === 'to-copy')
  for (const { playlistName, entriesChange } of destinationChanges(changeValues, copiedPlaylists)) {
    fakeSpotify.changeBeforeReadBack(playlistName, entriesChange)
  }
  if (unsavedItemsText !== undefined) {
    const categories = jobs.flatMap((job) => job.categories)
    fakeSpotify.leaveUnsaved(unsavedUrisFrom(unsavedItemsText, categories))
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

function canShow(shownName: string, fakeSpotify: FakeSpotify): boolean {
  return (
    shownName === SHOWN_LIBRARY ||
    fakeSpotify.destinationPlaylists().some(({ name }) => name === shownName)
  )
}

async function migrate(
  snapshot: SourceSnapshot,
  options: MigrateOptions,
  simulatedRun: SimulatedRun,
): Promise<JobOutcome> {
  const { selections, likedOrder, shownName } = options
  const { spotify, print } = simulatedRun
  const { fakeSpotify } = spotify
  const jobs = selections.map((text) =>
    migrationPlan(snapshot, selectionFrom(text, snapshot.playlists)),
  )
  prepareDestination(fakeSpotify, jobs, options)
  const outcome = await runJobs({ jobs, likedOrder }, simulatedRun)
  const isFinished = outcome.status === 'finished'
  if (shownName !== undefined && (isFinished || canShow(shownName, fakeSpotify))) {
    shownLines(shownName, fakeSpotify, snapshot).forEach(print)
  }
  return outcome
}

export async function migrateReport(commandLine: readonly string[]): Promise<string> {
  const options = migrateOptions(commandLine)
  const lines: string[] = []
  const print: Print = (line) => lines.push(line)
  const spotify = simulatedSpotify(options.readingOptions, options.errorOptions, print)
  const simulatedRun = { spotify, jobStorage: new MemoryJobStorage(), print }
  const simulatedSnapshot = new SimulatedSnapshot(simulatedRun)
  const snapshotOutcome = await simulatedSnapshot.take()
  const outcome =
    snapshotOutcome.status === 'finished'
      ? await migrate(await simulatedSnapshot.result(), options, simulatedRun)
      : snapshotOutcome
  return [...lines, ...outcomeLines(outcome)].join('\n')
}
