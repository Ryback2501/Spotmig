import type { DestinationClient } from '../spotify/destination-client.ts'
import {
  type AdditionProgress,
  type CopyEdit,
  isEdit,
  NOTHING_ADDED,
  progressFrom,
  withoutRefusedBatch,
  withPendingBatch,
} from './addition-progress.ts'
import { additionRequest } from './destination-requests.ts'
import type { DestinationWrites } from './destination-writes.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { copyContent, type PlaylistCopy } from './playlist-copy.ts'
import { isRefusedBatch } from './refused-batch.ts'
import type { MigratableEntry } from './snapshot-entries.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

type PlaylistEntries = readonly MigratableEntry<PlaylistItem>[]

export class PlaylistAddition {
  private readonly destinationClient: DestinationClient
  private readonly migrationStorage: MigrationStorage
  private readonly destinationWrites: DestinationWrites

  constructor(
    destinationClient: DestinationClient,
    migrationStorage: MigrationStorage,
    destinationWrites: DestinationWrites,
  ) {
    this.destinationClient = destinationClient
    this.migrationStorage = migrationStorage
    this.destinationWrites = destinationWrites
  }

  start(copy: PlaylistCopy, entries: PlaylistEntries): Promise<CopyEdit | null> {
    return this.addAfter(NOTHING_ADDED, copy, entries)
  }

  async resume(copy: PlaylistCopy, entries: PlaylistEntries): Promise<CopyEdit | null> {
    const storedProgress = await this.migrationStorage.additionProgress(copy.sourcePlaylistId)
    const progress = await this.checkedProgress(storedProgress ?? NOTHING_ADDED, copy, entries)
    return isEdit(progress) ? progress : this.addAfter(progress, copy, entries)
  }

  private async addAfter(
    startProgress: AdditionProgress,
    copy: PlaylistCopy,
    entries: PlaylistEntries,
  ): Promise<CopyEdit | null> {
    let progress = startProgress
    while (progress.confirmedCount + progress.refusedEntries.length < entries.length) {
      const pendingProgress = withPendingBatch(progress, entries)
      await this.migrationStorage.saveAdditionProgress(copy.sourcePlaylistId, pendingProgress)
      const newProgress = await this.addPendingBatch(pendingProgress, copy, entries)
      if (isEdit(newProgress)) {
        return newProgress
      }
      await this.migrationStorage.saveAdditionProgress(copy.sourcePlaylistId, newProgress)
      progress = newProgress
    }
    return null
  }

  private async addPendingBatch(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    entries: PlaylistEntries,
  ): Promise<AdditionProgress | CopyEdit> {
    try {
      return await this.sendPendingBatch(progress, copy, entries)
    } catch (error) {
      if (isRefusedBatch(error)) {
        return withoutRefusedBatch(progress, entries, error.status)
      }
      throw error
    }
  }

  private sendPendingBatch(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    entries: PlaylistEntries,
  ): Promise<AdditionProgress | CopyEdit> {
    const { confirmedCount, pendingUris } = progress
    return this.destinationWrites.send<AdditionProgress | CopyEdit>(
      additionRequest(copy.destinationPlaylistId, pendingUris),
      {
        confirmedResult: () => ({
          ...progress,
          confirmedCount: confirmedCount + pendingUris.length,
          pendingUris: [],
        }),
        findResult: async () => {
          const newProgress = await this.checkedProgress(progress, copy, entries)
          const isUnchanged = !isEdit(newProgress) && newProgress.confirmedCount === confirmedCount
          return isUnchanged ? null : newProgress
        },
      },
    )
  }

  private async checkedProgress(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    entries: PlaylistEntries,
  ): Promise<AdditionProgress | CopyEdit> {
    const content = await copyContent(this.destinationClient, copy, progress.confirmedCount)
    return progressFrom(progress, content, entries)
  }
}
