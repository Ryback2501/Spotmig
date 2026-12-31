import type { DestinationClient } from '../spotify/destination-client.ts'
import { numberField } from '../spotify/json-fields.ts'
import { ADDED_ENTRIES_LIMIT, additionRequest } from './destination-requests.ts'
import type { DestinationWrites } from './destination-writes.ts'
import type { AdditionProgress, MigrationStorage } from './migration-storage.ts'
import { unconfirmedEntriesRequest } from './playlist-requests.ts'
import { entryPage } from './playlist-responses.ts'
import { isSameItem } from './regional-version.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

interface PlaylistCopy {
  readonly sourcePlaylistId: string
  readonly destinationPlaylistId: string
}

interface CopyEdit {
  readonly expectedCount: number
  readonly foundCount: number
}

interface CopyContent {
  readonly totalCount: number
  readonly unconfirmedItems: readonly (PlaylistItem | null)[]
}

const NOTHING_ADDED: AdditionProgress = { confirmedCount: 0, pendingUris: [] }

function isEdit(progress: AdditionProgress | CopyEdit): progress is CopyEdit {
  return 'foundCount' in progress
}

function withPendingBatch(
  progress: AdditionProgress,
  items: readonly PlaylistItem[],
): AdditionProgress {
  if (progress.pendingUris.length > 0) {
    return progress
  }
  const { confirmedCount } = progress
  const pendingItems = items.slice(confirmedCount, confirmedCount + ADDED_ENTRIES_LIMIT)
  return { confirmedCount, pendingUris: pendingItems.map(({ uri }) => uri) }
}

function progressFrom(
  { confirmedCount, pendingUris }: AdditionProgress,
  { totalCount, unconfirmedItems }: CopyContent,
  items: readonly PlaylistItem[],
): AdditionProgress | CopyEdit {
  const appliedCount = totalCount - confirmedCount
  const isAllOrNothing = appliedCount === 0 || appliedCount === pendingUris.length
  const isPart = appliedCount > 0 && appliedCount < pendingUris.length
  const appliedItems = items.slice(confirmedCount, totalCount)
  const isStartOfBatch =
    isPart && appliedItems.every((item, index) => isSameItem(item, unconfirmedItems[index] ?? null))
  return isAllOrNothing || isStartOfBatch
    ? { confirmedCount: totalCount, pendingUris: pendingUris.slice(appliedCount) }
    : { expectedCount: confirmedCount, foundCount: totalCount }
}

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

  start(copy: PlaylistCopy, items: readonly PlaylistItem[]): Promise<CopyEdit | null> {
    return this.addAfter(NOTHING_ADDED, copy, items)
  }

  async resume(copy: PlaylistCopy, items: readonly PlaylistItem[]): Promise<CopyEdit | null> {
    const storedProgress = await this.migrationStorage.additionProgress(copy.sourcePlaylistId)
    const progress = await this.checkedProgress(storedProgress ?? NOTHING_ADDED, copy, items)
    return isEdit(progress) ? progress : this.addAfter(progress, copy, items)
  }

  private async addAfter(
    startProgress: AdditionProgress,
    copy: PlaylistCopy,
    items: readonly PlaylistItem[],
  ): Promise<CopyEdit | null> {
    let progress = startProgress
    while (progress.confirmedCount < items.length) {
      const pendingProgress = withPendingBatch(progress, items)
      await this.migrationStorage.saveAdditionProgress(copy.sourcePlaylistId, pendingProgress)
      const newProgress = await this.addPendingBatch(pendingProgress, copy, items)
      if (isEdit(newProgress)) {
        return newProgress
      }
      await this.migrationStorage.saveAdditionProgress(copy.sourcePlaylistId, newProgress)
      progress = newProgress
    }
    return null
  }

  private addPendingBatch(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    items: readonly PlaylistItem[],
  ): Promise<AdditionProgress | CopyEdit> {
    const { confirmedCount, pendingUris } = progress
    return this.destinationWrites.send<AdditionProgress | CopyEdit>(
      additionRequest(copy.destinationPlaylistId, pendingUris),
      {
        confirmedResult: () => ({
          confirmedCount: confirmedCount + pendingUris.length,
          pendingUris: [],
        }),
        findResult: async () => {
          const newProgress = await this.checkedProgress(progress, copy, items)
          const isUnchanged = !isEdit(newProgress) && newProgress.confirmedCount === confirmedCount
          return isUnchanged ? null : newProgress
        },
      },
    )
  }

  private async checkedProgress(
    progress: AdditionProgress,
    { destinationPlaylistId }: PlaylistCopy,
    items: readonly PlaylistItem[],
  ): Promise<AdditionProgress | CopyEdit> {
    const { confirmedCount } = progress
    const body = await this.destinationClient.send(
      unconfirmedEntriesRequest(destinationPlaylistId, confirmedCount),
    )
    const content = {
      totalCount: numberField(body, 'total'),
      unconfirmedItems: entryPage(body, confirmedCount).values.map(({ item }) => item),
    }
    return progressFrom(progress, content, items)
  }
}
