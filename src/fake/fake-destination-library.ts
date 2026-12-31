import type { HttpRequest, HttpResponse } from '../spotify/http-client.ts'

export class FakeDestinationLibrary {
  private readonly knownUris: ReadonlySet<string>

  constructor(knownUris: ReadonlySet<string>) {
    this.knownUris = knownUris
  }

  savedUris(): readonly string[] {
    throw new Error(`not implemented: saved ones of ${this.knownUris.size} URIs`)
  }

  leaveUnsaved(uris: readonly string[]): void {
    throw new Error(`not implemented: ${uris.length} URIs left unsaved`)
  }

  response({ method }: HttpRequest, url: URL): HttpResponse {
    throw new Error(`not implemented: ${method} ${url.pathname}`)
  }
}
