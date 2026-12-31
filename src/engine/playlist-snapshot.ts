import type { SourceClient } from '../spotify/source-client.ts'
import type { SnapshotStorage } from './snapshot-storage.ts'

export class PlaylistSnapshot {
  private readonly client: SourceClient
  private readonly storage: SnapshotStorage

  constructor(client: SourceClient, storage: SnapshotStorage) {
    this.client = client
    this.storage = storage
  }

  take(): Promise<void> {
    const parts = [typeof this.client, typeof this.storage]
    return Promise.reject(new Error(`not implemented: snapshot with ${parts.join(' ')}`))
  }
}
