import type { AdditionProgress } from '../engine/addition-progress.ts'
import type { CategoryResult } from '../engine/category-result.ts'
import type { JobStep } from '../engine/job-step.ts'
import type { LatestRun } from '../engine/latest-run.ts'
import type { MigrationStorage } from '../engine/migration-storage.ts'
import type { PlaylistVerification } from '../engine/playlist-verification.ts'
import type { SavingProgress } from '../engine/saving-progress.ts'
import type { CategoryName } from '../engine/source-snapshot.ts'
import type { JobDatabase } from './job-database.ts'
import type { StoredRecords } from './stored-records.ts'

type IdListName = 'copy-ids' | 'processed-playlist-ids'

async function storedIds(records: StoredRecords, name: IdListName): Promise<readonly string[]> {
  return (await records.value(name)) ?? []
}

async function addId(records: StoredRecords, name: IdListName, id: string): Promise<void> {
  const ids = await storedIds(records, name)
  if (!ids.includes(id)) {
    await records.save(name, [...ids, id])
  }
}

export class IndexedDbMigrationStorage implements MigrationStorage {
  private readonly database: JobDatabase

  constructor(database: JobDatabase) {
    this.database = database
  }

  existingPlaylistIds(): Promise<readonly string[] | null> {
    return this.database.read((records) => records.value('existing-playlist-ids'))
  }

  saveExistingPlaylistIds(playlistIds: readonly string[]): Promise<void> {
    return this.database.change((records) => records.save('existing-playlist-ids', playlistIds))
  }

  startPlaylistCreation(sourcePlaylistId: string): Promise<void> {
    return this.database.change((records) =>
      records.save('started-playlist-creation', true, sourcePlaylistId),
    )
  }

  cancelPlaylistCreation(sourcePlaylistId: string): Promise<void> {
    return this.database.change((records) =>
      records.delete('started-playlist-creation', sourcePlaylistId),
    )
  }

  async hasStartedPlaylistCreation(sourcePlaylistId: string): Promise<boolean> {
    const hasStarted = await this.database.read((records) =>
      records.value('started-playlist-creation', sourcePlaylistId),
    )
    return hasStarted !== null
  }

  copyIds(): Promise<readonly string[]> {
    return this.database.read((records) => storedIds(records, 'copy-ids'))
  }

  destinationPlaylistId(sourcePlaylistId: string): Promise<string | null> {
    return this.database.read((records) =>
      records.value('destination-playlist-id', sourcePlaylistId),
    )
  }

  saveDestinationPlaylistId(
    sourcePlaylistId: string,
    destinationPlaylistId: string,
  ): Promise<void> {
    return this.database.change(async (records) => {
      await records.save('destination-playlist-id', destinationPlaylistId, sourcePlaylistId)
      await addId(records, 'copy-ids', destinationPlaylistId)
    })
  }

  additionProgress(sourcePlaylistId: string): Promise<AdditionProgress | null> {
    return this.database.read((records) => records.value('addition-progress', sourcePlaylistId))
  }

  saveAdditionProgress(sourcePlaylistId: string, progress: AdditionProgress): Promise<void> {
    return this.database.change((records) =>
      records.save('addition-progress', progress, sourcePlaylistId),
    )
  }

  playlistVerification(sourcePlaylistId: string): Promise<PlaylistVerification | null> {
    return this.database.read((records) => records.value('playlist-verification', sourcePlaylistId))
  }

  savePlaylistVerification(
    sourcePlaylistId: string,
    verification: PlaylistVerification,
  ): Promise<void> {
    return this.database.change((records) =>
      records.save('playlist-verification', verification, sourcePlaylistId),
    )
  }

  processedPlaylistIds(): Promise<readonly string[]> {
    return this.database.read((records) => storedIds(records, 'processed-playlist-ids'))
  }

  markPlaylistProcessed(sourcePlaylistId: string): Promise<void> {
    return this.database.change((records) =>
      addId(records, 'processed-playlist-ids', sourcePlaylistId),
    )
  }

  replacePlaylistCopy(sourcePlaylistId: string): Promise<void> {
    return this.database.change(async (records) => {
      const replacedCopyCount = (await records.value('replaced-copy-count', sourcePlaylistId)) ?? 0
      await records.save('replaced-copy-count', replacedCopyCount + 1, sourcePlaylistId)
      await records.delete('started-playlist-creation', sourcePlaylistId)
      await records.delete('destination-playlist-id', sourcePlaylistId)
      await records.delete('addition-progress', sourcePlaylistId)
      await records.delete('playlist-verification', sourcePlaylistId)
      const processedIds = await storedIds(records, 'processed-playlist-ids')
      await records.save(
        'processed-playlist-ids',
        processedIds.filter((id) => id !== sourcePlaylistId),
      )
    })
  }

  async replacedCopyCount(sourcePlaylistId: string): Promise<number> {
    const replacedCopyCount = await this.database.read((records) =>
      records.value('replaced-copy-count', sourcePlaylistId),
    )
    return replacedCopyCount ?? 0
  }

  savingProgress(category: CategoryName): Promise<SavingProgress | null> {
    return this.database.read((records) => records.value('saving-progress', category))
  }

  saveSavingProgress(category: CategoryName, progress: SavingProgress): Promise<void> {
    return this.database.change((records) => records.save('saving-progress', progress, category))
  }

  categoryResult(category: CategoryName): Promise<CategoryResult | null> {
    return this.database.read((records) => records.value('category-result', category))
  }

  saveCategoryResult(category: CategoryName, result: CategoryResult): Promise<void> {
    return this.database.change((records) => records.save('category-result', result, category))
  }

  async jobSteps(): Promise<readonly JobStep[]> {
    return (await this.database.read((records) => records.value('job-steps'))) ?? []
  }

  saveJobSteps(steps: readonly JobStep[]): Promise<void> {
    return this.database.change((records) => records.save('job-steps', steps))
  }

  latestRun(): Promise<LatestRun | null> {
    return this.database.read((records) => records.value('latest-run'))
  }

  startRun(run: LatestRun, steps: readonly JobStep[]): Promise<void> {
    return this.database.change(async (records) => {
      await records.save('latest-run', run)
      await records.save('job-steps', steps)
    })
  }

  endRun(): Promise<void> {
    return this.database.change(async (records) => {
      const latestRun = await records.value('latest-run')
      if (latestRun !== null) {
        await records.save('latest-run', { ...latestRun, hasEnded: true })
      }
    })
  }
}
