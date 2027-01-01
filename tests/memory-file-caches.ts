class MemoryFileCache {
  readonly responseByAddress = new Map<string, Response>()
  readonly requests: Request[] = []

  addAll(requests: Request[]): Promise<void> {
    for (const request of requests) {
      this.requests.push(request)
      this.responseByAddress.set(request.url, new Response(`saved ${request.url}`))
    }
    return Promise.resolve()
  }

  match(address: string): Promise<Response | undefined> {
    return Promise.resolve(this.responseByAddress.get(address))
  }
}

export class MemoryFileCaches {
  private readonly cacheByName = new Map<string, MemoryFileCache>()
  private failure: Error | null = null

  break(failure: Error): void {
    this.failure = failure
  }

  open(name: string): Promise<MemoryFileCache> {
    if (this.failure !== null) {
      return Promise.reject(this.failure)
    }
    const fileCache = this.cacheByName.get(name) ?? new MemoryFileCache()
    this.cacheByName.set(name, fileCache)
    return Promise.resolve(fileCache)
  }

  keys(): Promise<readonly string[]> {
    return Promise.resolve([...this.cacheByName.keys()])
  }

  delete(name: string): Promise<boolean> {
    return Promise.resolve(this.cacheByName.delete(name))
  }
}
