import type { EditedPlaylists } from './edited-playlists.ts'
import type { LibraryMigration, LikedOrder } from './library-migration.ts'
import type { MigrationPlan } from './migration-plan.ts'
import type { PlaylistMigration } from './playlist-migration.ts'

export type MigrationJob = Pick<MigrationPlan, 'playlists' | 'categories'>

export class Migration {
  private readonly playlistMigration: PlaylistMigration
  private readonly libraryMigration: LibraryMigration
  private readonly editedPlaylists: EditedPlaylists

  constructor(
    playlistMigration: PlaylistMigration,
    libraryMigration: LibraryMigration,
    editedPlaylists: EditedPlaylists,
  ) {
    this.playlistMigration = playlistMigration
    this.libraryMigration = libraryMigration
    this.editedPlaylists = editedPlaylists
  }

  run(job: MigrationJob, likedOrder: LikedOrder): Promise<void> {
    const parts = [this.playlistMigration, this.libraryMigration, this.editedPlaylists].length
    const { playlists } = job
    return Promise.reject(
      new Error(`not implemented: ${parts} parts, ${playlists.length} playlists, ${likedOrder}`),
    )
  }
}
