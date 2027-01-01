import type { MigrationJob } from '../../src/engine/migration.ts'
import { migrationPlan } from '../../src/engine/migration-plan.ts'
import type { PlaylistToCopy } from '../../src/engine/snapshot-playlists.ts'
import type { SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import type { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import {
  type DestinationChange,
  destinationChanges,
  interruptionChange,
} from './destination-changes.ts'
import { unsavedUrisFrom } from './library-options.ts'
import { destinationLines, libraryLines } from './migrate-report.ts'
import { type MigrateOptions, migrateOptions } from './migrate-options.ts'
import { closingLines } from './closing-lines.ts'
import type { SimulatedOutcome } from './outcome-lines.ts'
import { refuseItem } from './retry-options.ts'
import { selectionFrom } from './selection-option.ts'
import { SimulatedJob } from './simulated-job.ts'
import { SimulatedMigration } from './simulated-migration.ts'
import { SimulatedSnapshot } from './simulated-snapshot.ts'
import { printRecords, type SimulatedRun, simulatedRun } from './simulated-run.ts'

const SHOWN_LIBRARY = 'library'

function copiedPlaylists(jobs: readonly MigrationJob[]): readonly PlaylistToCopy[] {
  const playlists = jobs.flatMap((job) => job.playlists)
  return playlists.filter((playlist) => playlist.kind === 'to-copy')
}

function changeWhileInterrupted(
  jobs: readonly MigrationJob[],
  { changeValues }: MigrateOptions,
  { interruptionPoint }: SimulatedRun,
): DestinationChange | undefined {
  const { 'edit-destination': playlistName } = changeValues
  if (playlistName === undefined) {
    return undefined
  }
  if (interruptionPoint.hasInterrupted()) {
    throw new Error(`--edit-destination: the interruption came before "${playlistName}" was copied`)
  }
  return interruptionChange(playlistName, copiedPlaylists(jobs))
}

function prepareDestination(
  fakeSpotify: FakeSpotify,
  jobs: readonly MigrationJob[],
  { changeValues, unsavedItemsText, retryOptions }: MigrateOptions,
): void {
  const changes = destinationChanges(changeValues, copiedPlaylists(jobs))
  for (const { playlistName, entriesChange } of changes) {
    fakeSpotify.changeBeforeReadBack(playlistName, entriesChange)
  }
  const categories = jobs.flatMap((job) => job.categories)
  if (unsavedItemsText !== undefined) {
    fakeSpotify.leaveUnsaved(unsavedUrisFrom(unsavedItemsText, categories))
  }
  const { refusedItemText } = retryOptions
  if (refusedItemText !== undefined) {
    refuseItem(refusedItemText, { playlists: copiedPlaylists(jobs), categories }, fakeSpotify)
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

interface SimulatedMigrationRun {
  readonly run: SimulatedRun
  readonly simulatedJob: SimulatedJob
}

async function migrate(
  snapshot: SourceSnapshot,
  options: MigrateOptions,
  { run, simulatedJob }: SimulatedMigrationRun,
): Promise<SimulatedOutcome> {
  const { selections, likedOrder, editChoice, retryOptions, reportOptions, shownName } = options
  const { spotify, print } = run
  const { fakeSpotify } = spotify
  const jobs = selections.map((text) =>
    migrationPlan(snapshot, selectionFrom(text, snapshot.playlists)),
  )
  prepareDestination(fakeSpotify, jobs, options)
  const simulatedMigration = new SimulatedMigration(run, simulatedJob, {
    likedOrder,
    editChoice,
    retryOptions,
    reportOptions,
    changeWhileInterrupted: changeWhileInterrupted(jobs, options, run),
  })
  const outcome = await simulatedMigration.run(jobs)
  const isFinished = outcome.status === 'finished'
  if (shownName !== undefined && (isFinished || canShow(shownName, fakeSpotify))) {
    shownLines(shownName, fakeSpotify, snapshot).forEach(print)
  }
  return outcome
}

export async function migrateReport(commandLine: readonly string[]): Promise<string> {
  const options = migrateOptions(commandLine)
  const lines: string[] = []
  const print = (line: string): number => lines.push(line)
  const run = await simulatedRun(options.runOptions, print, options.runStops)
  if (options.existingPlaylistName !== undefined) {
    run.spotify.fakeSpotify.createDestinationPlaylist(options.existingPlaylistName)
  }
  const { resumeOptions, storedJobOptions } = options
  if (storedJobOptions.seedsNewerJob) {
    await run.jobStorages.simulatedDatabase?.seedNewerJob()
  }
  const simulatedJob = new SimulatedJob(run, resumeOptions, storedJobOptions)
  const simulatedSnapshot = new SimulatedSnapshot(simulatedJob, run)
  const snapshotOutcome = await simulatedSnapshot.take()
  const outcome =
    snapshotOutcome.status === 'finished'
      ? await migrate(await simulatedSnapshot.result(), options, { run, simulatedJob })
      : snapshotOutcome
  if (storedJobOptions.dumpsStorage && !run.interruptionPoint.hasInterrupted()) {
    await printRecords(run)
  }
  return [...lines, ...(await closingLines(outcome, run))].join('\n')
}
