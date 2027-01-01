type StorageKeeper = Pick<StorageManager, 'persist' | 'persisted'>

export class StoragePersistence {
  private readonly storageKeeper: StorageKeeper | null

  constructor(storageKeeper: StorageKeeper | null) {
    this.storageKeeper = storageKeeper
  }

  async isGranted(): Promise<boolean> {
    try {
      return (await this.storageKeeper?.persisted()) ?? false
    } catch {
      return false
    }
  }

  async request(): Promise<'granted' | 'refused'> {
    try {
      return (await this.storageKeeper?.persist()) === true ? 'granted' : 'refused'
    } catch {
      return 'refused'
    }
  }
}
