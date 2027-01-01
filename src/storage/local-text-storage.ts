function rethrowUnlessRefused(error: unknown): void {
  if (!(error instanceof DOMException)) {
    throw error
  }
}

export class LocalTextStorage {
  private readonly key: string
  private readonly openStorage: () => Storage | null

  constructor(key: string, openStorage: () => Storage | null) {
    this.key = key
    this.openStorage = openStorage
  }

  text(): string | null {
    try {
      return this.openStorage()?.getItem(this.key) ?? null
    } catch (error) {
      rethrowUnlessRefused(error)
      return null
    }
  }

  save(text: string): void {
    try {
      this.openStorage()?.setItem(this.key, text)
    } catch (error) {
      rethrowUnlessRefused(error)
    }
  }
}
