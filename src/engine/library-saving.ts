import type { Clock } from '../spotify/clock.ts'
import type { DestinationWrites } from './destination-writes.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { CategoryName } from './source-snapshot.ts'

export class LibrarySaving {
  private readonly destinationWrites: DestinationWrites
  private readonly migrationStorage: MigrationStorage
  private readonly clock: Clock

  constructor(
    destinationWrites: DestinationWrites,
    migrationStorage: MigrationStorage,
    clock: Clock,
  ) {
    this.destinationWrites = destinationWrites
    this.migrationStorage = migrationStorage
    this.clock = clock
  }

  saveInBatches(category: CategoryName, uris: readonly string[]): Promise<void> {
    const parts = [this.destinationWrites, this.migrationStorage, this.clock, uris].length
    return Promise.reject(new Error(`not implemented: saving ${category} with ${parts} parts`))
  }

  saveOneByOne(category: CategoryName, uris: readonly string[]): Promise<void> {
    return this.saveInBatches(category, uris)
  }
}
