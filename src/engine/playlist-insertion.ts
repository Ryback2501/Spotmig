import type { DestinationClient } from '../spotify/destination-client.ts'
import { type AdditionProgress, type CopyEdit, isEdit, NOTHING_ADDED } from './addition-progress.ts'
import { insertionRequest } from './destination-requests.ts'
import type { DestinationWrites } from './destination-writes.ts'
import {
  type Insertion,
  insertionOf,
  progressAfterInsertion,
  progressAfterRefusal,
  progressFromContent,
} from './insertion-progress.ts'
import type { MigrationStorage } from './migration-storage.ts'
import { copyContent, type PlaylistCopy } from './playlist-copy.ts'
import { isRefusedBatch } from './refused-batch.ts'
import type { MigratableEntry } from './snapshot-entries.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

type PlaylistEntries = readonly MigratableEntry<PlaylistItem>[]

export class PlaylistInsertion {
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

  async insertRefusedEntries(
    copy: PlaylistCopy,
    entries: PlaylistEntries,
  ): Promise<CopyEdit | null> {
    const progress =
      (await this.migrationStorage.additionProgress(copy.sourcePlaylistId)) ?? NOTHING_ADDED
    const { refusedEntries, pendingPosition } = progress
    const nextEntry =
      refusedEntries.find(({ position }) => position === pendingPosition) ?? refusedEntries[0]
    if (nextEntry === undefined) {
      return null
    }
    const nextInsertion = insertionOf(nextEntry, progress, entries)
    const checkedProgress = await this.checkedProgress(progress, copy, nextInsertion)
    return isEdit(checkedProgress)
      ? checkedProgress
      : this.insertEach(checkedProgress, copy, entries)
  }

  private async insertEach(
    startProgress: AdditionProgress,
    copy: PlaylistCopy,
    entries: PlaylistEntries,
  ): Promise<CopyEdit | null> {
    let progress = startProgress
    await this.migrationStorage.saveAdditionProgress(copy.sourcePlaylistId, progress)
    for (const refusedEntry of startProgress.refusedEntries) {
      const insertion = insertionOf(refusedEntry, progress, entries)
      const pendingProgress = { ...progress, pendingPosition: refusedEntry.position }
      await this.migrationStorage.saveAdditionProgress(copy.sourcePlaylistId, pendingProgress)
      const newProgress = await this.insert(pendingProgress, copy, insertion)
      if (isEdit(newProgress)) {
        return newProgress
      }
      await this.migrationStorage.saveAdditionProgress(copy.sourcePlaylistId, newProgress)
      progress = newProgress
    }
    return null
  }

  private async insert(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    insertion: Insertion,
  ): Promise<AdditionProgress | CopyEdit> {
    try {
      return await this.sendInsertion(progress, copy, insertion)
    } catch (error) {
      if (isRefusedBatch(error)) {
        return progressAfterRefusal(progress, insertion, error.status)
      }
      throw error
    }
  }

  private sendInsertion(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    insertion: Insertion,
  ): Promise<AdditionProgress | CopyEdit> {
    const { refusedEntry, index } = insertion
    return this.destinationWrites.send<AdditionProgress | CopyEdit>(
      insertionRequest(copy.destinationPlaylistId, refusedEntry.item.uri, index),
      {
        confirmedResult: () => progressAfterInsertion(progress, insertion),
        findResult: async () => {
          const newProgress = await this.checkedProgress(progress, copy, insertion)
          const isUnchanged =
            !isEdit(newProgress) && newProgress.confirmedCount === progress.confirmedCount
          return isUnchanged ? null : newProgress
        },
      },
    )
  }

  private async checkedProgress(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    insertion: Insertion,
  ): Promise<AdditionProgress | CopyEdit> {
    const content = await copyContent(this.destinationClient, copy, insertion.index)
    return progressFromContent(progress, insertion, content)
  }
}
