const CACHE_PREFIX = 'spotmig:'

interface FileCache {
  addAll(requests: Request[]): Promise<void>
  match(address: string): Promise<Response | undefined>
}

interface FileCaches {
  open(name: string): Promise<FileCache>
  keys(): Promise<readonly string[]>
  delete(name: string): Promise<boolean>
}

export interface BuiltFile {
  readonly name: string
  readonly integrity: string
}

interface AppBuild {
  readonly folderAddress: string
  readonly files: readonly BuiltFile[]
  readonly buildId: string
}

export class AppFiles {
  private readonly fileCaches: FileCaches
  private readonly fetchFile: (request: Request) => Promise<Response>
  private readonly folderAddress: string
  private readonly integrityByAddress: ReadonlyMap<string, string>
  private readonly cacheName: string

  constructor(
    fileCaches: FileCaches,
    fetchFile: (request: Request) => Promise<Response>,
    { folderAddress, files, buildId }: AppBuild,
  ) {
    this.fileCaches = fileCaches
    this.fetchFile = fetchFile
    this.folderAddress = folderAddress
    this.integrityByAddress = new Map(
      files.map(({ name, integrity }) => [new URL(name, folderAddress).href, integrity]),
    )
    this.cacheName = `${CACHE_PREFIX}app:${buildId}`
  }

  async save(): Promise<void> {
    const fileCache = await this.fileCaches.open(this.cacheName)
    await fileCache.addAll(
      [...this.integrityByAddress].map(
        ([address, integrity]) => new Request(address, { cache: 'reload', integrity }),
      ),
    )
  }

  async saveMissingFiles(): Promise<void> {
    const addresses = [...this.integrityByAddress.keys()]
    const savedFiles = await Promise.all(addresses.map((address) => this.savedFile(address)))
    if (savedFiles.includes(undefined)) {
      await this.save()
    }
  }

  async deleteOldBuilds(): Promise<void> {
    const names = await this.fileCaches.keys()
    const oldNames = names.filter(
      (name) => name.startsWith(CACHE_PREFIX) && name !== this.cacheName,
    )
    await Promise.all(oldNames.map((name) => this.fileCaches.delete(name)))
  }

  response(request: Request): Promise<Response> | null {
    const fileAddress = this.fileAddress(request.url)
    return request.method === 'GET' && this.integrityByAddress.has(fileAddress)
      ? this.savedOrFetchedFile(fileAddress, request)
      : null
  }

  private fileAddress(requestedAddress: string): string {
    const { origin, pathname } = new URL(requestedAddress)
    const address = `${origin}${pathname}`
    return address === this.folderAddress ? `${address}index.html` : address
  }

  private async savedOrFetchedFile(fileAddress: string, request: Request): Promise<Response> {
    return (await this.savedFile(fileAddress)) ?? this.fetchFile(request)
  }

  private async savedFile(fileAddress: string): Promise<Response | undefined> {
    try {
      const fileCache = await this.fileCaches.open(this.cacheName)
      return await fileCache.match(fileAddress)
    } catch (error) {
      if (!(error instanceof DOMException)) {
        throw error
      }
      return undefined
    }
  }
}
