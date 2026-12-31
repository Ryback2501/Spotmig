import type { Clock } from '../spotify/clock.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import type { PlannedCategory } from './migration-plan.ts'
import type { MigrationStorage } from './migration-storage.ts'

export type LikedOrder = 'fast' | 'exact'

export class LibraryMigration {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage
  private readonly clock: Clock

  constructor(
    destinationClient: DestinationClient,
    migrationStorage: MigrationStorage,
    clock: Clock,
  ) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
    this.clock = clock
  }

  async run(categories: readonly PlannedCategory[], likedOrder: LikedOrder): Promise<void> {
    const parts = [this.destinationClient, this.migrationStorage, this.clock]
    await Promise.reject(
      new Error(`not implemented: ${likedOrder} ${categories.length} ${parts.length}`),
    )
  }
}
