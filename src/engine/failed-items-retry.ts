import type { LibraryMigration, LikedOrder } from './library-migration.ts'
import type { Migration, MigrationJob } from './migration.ts'
import type { PlaylistRetry } from './playlist-retry.ts'

export class FailedItemsRetry {
  private readonly migration: Migration
  private readonly playlistRetry: PlaylistRetry
  private readonly libraryMigration: LibraryMigration

  constructor(
    migration: Migration,
    playlistRetry: PlaylistRetry,
    libraryMigration: LibraryMigration,
  ) {
    this.migration = migration
    this.playlistRetry = playlistRetry
    this.libraryMigration = libraryMigration
  }

  async retryableJob({ playlists, categories }: MigrationJob): Promise<MigrationJob> {
    return {
      playlists: await this.playlistRetry.retryablePlaylists(playlists),
      categories: await this.libraryMigration.retryableCategories(categories),
    }
  }

  async run(job: MigrationJob, likedOrder: LikedOrder): Promise<void> {
    await this.playlistRetry.run(job.playlists)
    await this.libraryMigration.retryFailedItems(job.categories, likedOrder)
    await this.migration.run(job, likedOrder)
  }
}
