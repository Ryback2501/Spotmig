import type { Backoff } from '../spotify/backoff.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import type { MigrationStorage } from './migration-storage.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

export interface PlaylistCopy {
  readonly sourcePlaylistId: string
  readonly destinationPlaylistId: string
}

export interface CopyEdit {
  readonly expectedCount: number
  readonly foundCount: number
}

export class PlaylistAddition {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage
  private readonly backoff: Backoff

  constructor(
    destinationClient: DestinationClient,
    migrationStorage: MigrationStorage,
    backoff: Backoff,
  ) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
    this.backoff = backoff
  }

  start(copy: PlaylistCopy, items: readonly PlaylistItem[]): Promise<CopyEdit | null> {
    return this.resume(copy, items)
  }

  resume(copy: PlaylistCopy, items: readonly PlaylistItem[]): Promise<CopyEdit | null> {
    const parts = [this.destinationClient, this.migrationStorage, this.backoff, copy, items].length
    return Promise.reject(new Error(`not implemented: adding entries with ${parts} parts`))
  }
}
