import { ChoiceNeededError, type EditedPlaylists } from './edited-playlists.ts'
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

  async run({ playlists, categories }: MigrationJob, likedOrder: LikedOrder): Promise<void> {
    await this.playlistMigration.run(playlists)
    await this.libraryMigration.run(categories, likedOrder)
    const [firstWaitingPlaylist] = await this.editedPlaylists.waitingPlaylists(playlists)
    if (firstWaitingPlaylist !== undefined) {
      throw new ChoiceNeededError(firstWaitingPlaylist.playlist.name)
    }
  }
}
