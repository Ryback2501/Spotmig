export class SessionValueStorage<Value> {
  private readonly key: string
  private readonly webStorage: Storage

  constructor(key: string, webStorage: Storage) {
    this.key = key
    this.webStorage = webStorage
  }

  value(): Value | null {
    const text = this.webStorage.getItem(this.key)
    return text === null ? null : JSON.parse(text)
  }

  save(value: Value): void {
    this.webStorage.setItem(this.key, JSON.stringify(value))
  }

  delete(): void {
    this.webStorage.removeItem(this.key)
  }
}
