import type { SourceClient } from '../spotify/source-client.ts'
import { SpotifyRequestError } from '../spotify/spotify-request.ts'
import { LIBRARY_CATEGORIES, type LibraryCategory } from './library-categories.ts'
import type { SnapshotStorage } from './snapshot-storage.ts'

const UNAVAILABLE_STATUSES: readonly number[] = [403, 404]

function saysUnavailable(error: unknown): boolean {
  return error instanceof SpotifyRequestError && UNAVAILABLE_STATUSES.includes(error.status)
}

export class LibrarySnapshot {
  private readonly sourceClient: SourceClient
  private readonly snapshotStorage: SnapshotStorage

  constructor(sourceClient: SourceClient, snapshotStorage: SnapshotStorage) {
    this.sourceClient = sourceClient
    this.snapshotStorage = snapshotStorage
  }

  async take(): Promise<void> {
    for (const category of LIBRARY_CATEGORIES) {
      if (!(await this.snapshotStorage.isCategoryUnavailable(category.name))) {
        await this.readCategory(category)
      }
    }
  }

  private async readCategory(category: LibraryCategory): Promise<void> {
    try {
      await this.readPages(category)
    } catch (error) {
      if (!category.canBeUnavailable || !saysUnavailable(error)) {
        throw error
      }
      await this.snapshotStorage.markCategoryUnavailable(category.name)
    }
  }

  private async readPages(category: LibraryCategory): Promise<void> {
    const storedPages = await this.snapshotStorage.categoryPages(category.name)
    let entryCount = storedPages.flatMap((page) => page.entries).length
    let start = storedPages.at(-1)?.nextStart
    while (start !== null) {
      const body = await this.sourceClient.send(category.request(start))
      const page = category.page(body, start, entryCount)
      await this.snapshotStorage.saveCategoryPage(category.name, page)
      entryCount += page.entries.length
      start = page.nextStart
    }
  }
}
