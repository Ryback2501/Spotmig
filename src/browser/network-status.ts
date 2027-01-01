interface NetworkEvents {
  addEventListener(type: 'online' | 'offline', listener: () => void): void
}

export class NetworkStatus {
  private readonly connection: { readonly onLine: boolean }
  private readonly networkEvents: NetworkEvents

  constructor(connection: { readonly onLine: boolean }, networkEvents: NetworkEvents) {
    this.connection = connection
    this.networkEvents = networkEvents
  }

  isOffline(): boolean {
    return !this.connection.onLine
  }

  onChange(listener: () => void): void {
    this.networkEvents.addEventListener('online', listener)
    this.networkEvents.addEventListener('offline', listener)
  }
}
