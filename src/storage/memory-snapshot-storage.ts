import type { SnapshotStorage } from '../engine/snapshot-storage.ts'

function notImplemented(): Promise<never> {
  return Promise.reject(new Error('not implemented: snapshot storage in memory'))
}

export class MemorySnapshotStorage implements SnapshotStorage {
  account = notImplemented
  saveAccount = notImplemented
  playlistPages = notImplemented
  savePlaylistPage = notImplemented
  playlistReading = notImplemented
  startPlaylistReading = notImplemented
  finishPlaylistReading = notImplemented
  entryPages = notImplemented
  saveEntryPage = notImplemented
}
