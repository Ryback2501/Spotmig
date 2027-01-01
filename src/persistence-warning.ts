import type { PersistenceAnswer, StoragePersistence } from './browser/storage-persistence.ts'
import { StorageError } from './engine/storage-error.ts'
import type { PersistenceWarningStorage } from './storage/persistence-warning-storage.ts'

interface WarningPage {
  showPersistenceWarning(onClose: () => void): void
  removePersistenceWarning(): void
  reportFailure(work: Promise<void>): void
}

async function ignoreStorageError(change: Promise<void>): Promise<void> {
  try {
    await change
  } catch (error) {
    if (!(error instanceof StorageError)) {
      throw error
    }
  }
}

export class PersistenceWarning {
  private readonly page: WarningPage
  private readonly storagePersistence: StoragePersistence
  private readonly warningStorage: PersistenceWarningStorage
  private latestRequest: Promise<PersistenceAnswer> | null = null

  constructor(
    page: WarningPage,
    storagePersistence: StoragePersistence,
    warningStorage: PersistenceWarningStorage,
  ) {
    this.page = page
    this.storagePersistence = storagePersistence
    this.warningStorage = warningStorage
  }

  async showUnlessGranted(): Promise<void> {
    if (await this.storagePersistence.isGranted()) {
      return
    }
    await ignoreStorageError(this.warningStorage.saveOpenWarning())
    const request = this.storagePersistence.request()
    this.latestRequest = request
    const answer = await request
    if (this.latestRequest !== request) {
      return
    }
    if (answer === 'granted') {
      await ignoreStorageError(this.warningStorage.deleteOpenWarning())
    } else {
      this.show()
    }
  }

  async showIfOpen(): Promise<void> {
    if (
      (await this.warningStorage.hasOpenWarning()) &&
      !(await this.storagePersistence.isGranted())
    ) {
      this.show()
    }
  }

  forget(): void {
    this.latestRequest = null
    this.page.removePersistenceWarning()
  }

  private show(): void {
    this.page.showPersistenceWarning(() => {
      this.page.reportFailure(ignoreStorageError(this.warningStorage.deleteOpenWarning()))
    })
  }
}
