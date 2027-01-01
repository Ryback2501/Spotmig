import type { StoragePersistence } from './browser/storage-persistence.ts'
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
  private readonly persistenceWarningStorage: PersistenceWarningStorage
  private jobEnd = new AbortController()

  constructor(
    page: WarningPage,
    storagePersistence: StoragePersistence,
    persistenceWarningStorage: PersistenceWarningStorage,
  ) {
    this.page = page
    this.storagePersistence = storagePersistence
    this.persistenceWarningStorage = persistenceWarningStorage
  }

  async askBrowserOrWarn(): Promise<void> {
    const { signal } = this.jobEnd
    if (await this.storagePersistence.isGranted()) {
      return
    }
    await ignoreStorageError(this.persistenceWarningStorage.saveOpenWarning())
    const answer = await this.storagePersistence.request()
    if (signal.aborted) {
      return
    }
    if (answer === 'granted') {
      await ignoreStorageError(this.persistenceWarningStorage.deleteOpenWarning())
    } else {
      this.show()
    }
  }

  async showIfOpen(): Promise<void> {
    if (
      (await this.persistenceWarningStorage.hasOpenWarning()) &&
      !(await this.storagePersistence.isGranted())
    ) {
      this.show()
    }
  }

  forget(): void {
    this.jobEnd.abort()
    this.jobEnd = new AbortController()
    this.page.removePersistenceWarning()
  }

  private show(): void {
    this.page.showPersistenceWarning(() => {
      this.page.reportFailure(
        ignoreStorageError(this.persistenceWarningStorage.deleteOpenWarning()),
      )
    })
  }
}
