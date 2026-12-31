import { EditedPlaylists } from '../../src/engine/edited-playlists.ts'
import { LibraryMigration, type LikedOrder } from '../../src/engine/library-migration.ts'
import { LibrarySaving } from '../../src/engine/library-saving.ts'
import { Migration, type MigrationJob } from '../../src/engine/migration.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import { PlaylistAddition } from '../../src/engine/playlist-addition.ts'
import { PlaylistCreation } from '../../src/engine/playlist-creation.ts'
import { PlaylistMigration } from '../../src/engine/playlist-migration.ts'
import { MemoryMigrationStorage } from '../../src/storage/memory-migration-storage.ts'
import type { DestinationChange } from './destination-changes.ts'
import { SimulatedInterruption } from './interruption-point.ts'
import { newLines, processedWork } from './processed-work.ts'
import { type SimulatedEngine, simulatedEngine } from './simulated-engine.ts'
import type { SimulatedRun } from './simulated-run.ts'

export type EditChoice = 'skip' | 'fresh-copy'

interface MigrationChoices {
  readonly likedOrder: LikedOrder
  readonly editChoice: EditChoice | undefined
  readonly changeWhileInterrupted: DestinationChange | undefined
}

function waitsForChoice(outcome: JobOutcome): boolean {
  return outcome.status === 'paused' && outcome.pause.state === 'waiting-for-choice'
}

export class SimulatedMigration {
  private readonly simulatedRun: SimulatedRun
  private readonly migrationChoices: MigrationChoices
  private readonly migrationStorage = new MemoryMigrationStorage()
  private readonly editedPlaylists = new EditedPlaylists(this.migrationStorage)

  constructor(simulatedRun: SimulatedRun, migrationChoices: MigrationChoices) {
    this.simulatedRun = simulatedRun
    this.migrationChoices = migrationChoices
  }

  async run(jobs: readonly MigrationJob[]): Promise<JobOutcome> {
    const { print } = this.simulatedRun
    for (const job of jobs) {
      const earlierWork = await processedWork(job, this.migrationStorage)
      const outcome = await this.runWithChoices(job)
      const lines = await newLines(job, earlierWork, this.migrationStorage)
      lines.forEach(print)
      if (outcome.status !== 'finished') {
        return outcome
      }
      if (lines.length === 0) {
        print('Nothing to migrate')
      }
    }
    return { status: 'finished' }
  }

  private async runWithChoices(job: MigrationJob): Promise<JobOutcome> {
    const { editChoice } = this.migrationChoices
    let outcome = await this.runWithInterruption(job)
    while (editChoice !== undefined && waitsForChoice(outcome)) {
      await this.choose(editChoice, job)
      outcome = await this.runWithInterruption(job)
    }
    return outcome
  }

  private async choose(editChoice: EditChoice, { playlists }: MigrationJob): Promise<void> {
    for (const playlist of await this.editedPlaylists.waitingPlaylists(playlists)) {
      await (editChoice === 'skip'
        ? this.editedPlaylists.skip(playlist)
        : this.editedPlaylists.copyAgain(playlist))
    }
  }

  private async runWithInterruption(job: MigrationJob): Promise<JobOutcome> {
    try {
      return await this.runWithFreshEngine(job)
    } catch (error) {
      if (!(error instanceof SimulatedInterruption)) {
        throw error
      }
      this.simulatedRun.print(`${error.message}: a fresh engine continues`)
      this.changeDestination()
      return this.runWithFreshEngine(job)
    }
  }

  private changeDestination(): void {
    const { changeWhileInterrupted } = this.migrationChoices
    if (changeWhileInterrupted !== undefined) {
      const { playlistName, entriesChange } = changeWhileInterrupted
      this.simulatedRun.spotify.fakeSpotify.editDestination(playlistName, entriesChange)
    }
  }

  private runWithFreshEngine(job: MigrationJob): Promise<JobOutcome> {
    const engine = simulatedEngine(this.simulatedRun)
    const migration = this.migrationWith(engine)
    return engine.pausableJob.run(() => migration.run(job, this.migrationChoices.likedOrder))
  }

  private migrationWith(engine: SimulatedEngine): Migration {
    const { destinationClient, destinationPlaylists, destinationWrites, clock } = engine
    const { migrationStorage } = this
    const playlistMigration = new PlaylistMigration(destinationPlaylists, migrationStorage, {
      playlistCreation: new PlaylistCreation(
        destinationPlaylists,
        migrationStorage,
        destinationWrites,
      ),
      playlistAddition: new PlaylistAddition(
        destinationClient,
        migrationStorage,
        destinationWrites,
      ),
    })
    const libraryMigration = new LibraryMigration(
      destinationClient,
      migrationStorage,
      new LibrarySaving(destinationWrites, migrationStorage, clock),
    )
    return new Migration(playlistMigration, libraryMigration, this.editedPlaylists)
  }
}
