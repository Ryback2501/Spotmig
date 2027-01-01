import type { StoragePersistence } from './browser/storage-persistence.ts'
import { StorageError } from './engine/storage-error.ts'
import type { PersistenceWarningStorage } from './storage/persistence-warning-storage.ts'

interface WarningPage {
  showPersistenceWarning(onClose: () => void): void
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
    if ((await this.storagePersistence.request()) === 'granted') {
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

  private show(): void {
    this.page.showPersistenceWarning(() => {
      this.page.reportFailure(ignoreStorageError(this.warningStorage.deleteOpenWarning()))
    })
  }
}
