import { parseArgs } from 'node:util'

import type { LikedOrder } from '../../src/engine/library-migration.ts'
import type { MigrationJob } from '../../src/engine/migration.ts'
import { migrationPlan } from '../../src/engine/migration-plan.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import type { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import { CHANGE_OPTIONS, type ChangeValues, destinationChanges } from './destination-changes.ts'
import { LIBRARY_OPTIONS, likedOrderFrom, unsavedUrisFrom } from './library-options.ts'
import { destinationLines, libraryLines } from './migrate-report.ts'
import { runJobs } from './migration-jobs.ts'
import { closingLines } from './closing-lines.ts'
import { RUN_OPTIONS, type RunOptions, runOptions } from './run-options.ts'
import { selectionFrom } from './selection-option.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { type SimulatedRun, simulatedRun } from './simulated-run.ts'

const SHOWN_LIBRARY = 'library'

interface MigrateOptions {
  readonly runOptions: RunOptions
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
      ...RUN_OPTIONS,
      ...CHANGE_OPTIONS,
      ...LIBRARY_OPTIONS,
      select: { type: 'string', default: 'all' },
      'then-select': { type: 'string' },
      'show-destination': { type: 'string' },
    },
  })
  const { select, 'then-select': laterSelect } = values
  return {
    runOptions: runOptions(values),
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
  run: SimulatedRun,
): Promise<JobOutcome> {
  const { selections, likedOrder, shownName } = options
  const { spotify, print } = run
  const { fakeSpotify } = spotify
  const jobs = selections.map((text) =>
    migrationPlan(snapshot, selectionFrom(text, snapshot.playlists)),
  )
  prepareDestination(fakeSpotify, jobs, options)
  const outcome = await runJobs({ jobs, likedOrder }, run)
  const isFinished = outcome.status === 'finished'
  if (shownName !== undefined && (isFinished || canShow(shownName, fakeSpotify))) {
    shownLines(shownName, fakeSpotify, snapshot).forEach(print)
  }
  return outcome
}

export async function migrateReport(commandLine: readonly string[]): Promise<string> {
  const options = migrateOptions(commandLine)
  const lines: string[] = []
  const run = simulatedRun(options.runOptions, (line) => lines.push(line))
  const simulatedSnapshot = new SimulatedSnapshot(run)
  const snapshotOutcome = await simulatedSnapshot.take()
  const outcome =
    snapshotOutcome.status === 'finished'
      ? await migrate(await simulatedSnapshot.result(), options, run)
      : snapshotOutcome
  return [...lines, ...(await closingLines(outcome, run))].join('\n')
}
