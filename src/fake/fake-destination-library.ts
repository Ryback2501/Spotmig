import type { HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { refusal } from './fake-responses.ts'

const URIS_MAXIMUM_LIMIT = 40

export class FakeDestinationLibrary {
  private readonly knownUris: ReadonlySet<string>
  private readonly currentUris = new Set<string>()
  private readonly leftUnsavedUris = new Set<string>()

  constructor(knownUris: ReadonlySet<string>) {
    this.knownUris = knownUris
  }

  savedUris(): readonly string[] {
    return [...this.currentUris]
  }

  leaveUnsaved(uris: readonly string[]): void {
    for (const uri of uris) {
      this.leftUnsavedUris.add(uri)
    }
  }

  response({ method }: HttpRequest, path: string, url: URL): HttpResponse {
    const isSave = method === 'PUT' && path === '/me/library'
    const isCheck = method === 'GET' && path === '/me/library/contains'
    if (!isSave && !isCheck) {
      return refusal(404, 'not-found')
    }
    const uris = (url.searchParams.get('uris') ?? '').split(',')
    if (uris.length > URIS_MAXIMUM_LIMIT) {
      return refusal(400, 'over-limit')
    }
    return isSave ? this.saveResponse(uris) : this.checkResponse(uris)
  }

  private saveResponse(uris: readonly string[]): HttpResponse {
    if (uris.some((uri) => !this.knownUris.has(uri))) {
      return refusal(400, 'unknown-item')
    }
    for (const uri of uris.filter((sentUri) => !this.leftUnsavedUris.has(sentUri))) {
      this.currentUris.add(uri)
    }
    return { status: 200, body: null }
  }

  private checkResponse(uris: readonly string[]): HttpResponse {
    return { status: 200, body: uris.map((uri) => this.currentUris.has(uri)) }
  }
}
