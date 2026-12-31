import { type Backoff, MAXIMUM_ATTEMPTS } from '../spotify/backoff.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import { NetworkError } from '../spotify/http-client.ts'
import { numberField } from '../spotify/json-fields.ts'
import { isUncertain } from '../spotify/request-retries.ts'
import { SpotifyRequestError } from '../spotify/spotify-request.ts'
import { ADDED_ENTRIES_LIMIT, additionRequest } from './destination-requests.ts'
import type { AdditionProgress, MigrationStorage } from './migration-storage.ts'
import { unconfirmedEntriesRequest } from './playlist-requests.ts'
import { entryPage } from './playlist-responses.ts'
import { isSameItem } from './regional-version.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

export interface PlaylistCopy {
  readonly sourcePlaylistId: string
  readonly destinationPlaylistId: string
}

export interface CopyEdit {
  readonly expectedCount: number
  readonly foundCount: number
}

interface CopyContent {
  readonly totalCount: number
  readonly unconfirmedItems: readonly (PlaylistItem | null)[]
}

const NOTHING_ADDED: AdditionProgress = { confirmedCount: 0, pendingUris: [] }

function isUncertainWrite(error: unknown): boolean {
  return error instanceof SpotifyRequestError
    ? isUncertain(error.response)
    : error instanceof NetworkError
}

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

  private async addPendingBatch(
    progress: AdditionProgress,
    copy: PlaylistCopy,
    items: readonly PlaylistItem[],
  ): Promise<AdditionProgress | CopyEdit> {
    const { confirmedCount, pendingUris } = progress
    for (let attemptNumber = 1; ; attemptNumber += 1) {
      const sendingResult = await this.sendBatch(copy, pendingUris, attemptNumber)
      if (sendingResult === 'confirmed') {
        return { confirmedCount: confirmedCount + pendingUris.length, pendingUris: [] }
      }
      await this.backoff.start(attemptNumber)
      const newProgress = await this.checkedProgress(progress, copy, items)
      if (isEdit(newProgress) || newProgress.confirmedCount > confirmedCount) {
        return newProgress
      }
    }
  }

  private async sendBatch(
    { destinationPlaylistId }: PlaylistCopy,
    uris: readonly string[],
    attemptNumber: number,
  ): Promise<'confirmed' | 'uncertain'> {
    try {
      await this.destinationClient.send(additionRequest(destinationPlaylistId, uris))
      return 'confirmed'
    } catch (error) {
      if (attemptNumber === MAXIMUM_ATTEMPTS || !isUncertainWrite(error)) {
        throw error
      }
      return 'uncertain'
    }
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
