import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { demoDestination } from './demo-destination.ts'
import type { FakeAccount, FakePlaylist } from './fake-account.ts'
import { libraryResponse } from './fake-library.ts'
import { pageOf, refusal } from './fake-responses.ts'
import { isRemovedEndpoint } from './removed-endpoints.ts'
import { selectedFields } from './selected-fields.ts'

const PLAYLISTS_MAXIMUM_LIMIT = 50
const ITEMS_MAXIMUM_LIMIT = 100

function withSelectedFields(response: HttpResponse, fields: string | null): HttpResponse {
  if (fields === null || response.status !== 200) {
    return response
  }
  return { status: response.status, body: selectedFields(response.body, fields) }
}

export class FakeSpotify implements HttpClient {
  private readonly source: FakeAccount
  private readonly destination: FakeAccount
  private readonly versionNumbers = new Map<string, number>()
  private readonly pendingChanges = new Map<string, number>()
  private readonly refusedReads = new Map<string, number>()

  constructor(source: FakeAccount, destination = demoDestination()) {
    this.source = source
    this.destination = destination
  }

  destinationPlaylists(): readonly FakePlaylist[] {
    throw new Error(`not implemented: playlists of ${this.destination.userId}`)
  }

  changeDuringReads(playlistName: string, changes: number): void {
    const playlist = this.source.playlists.find(({ name }) => name === playlistName)
    if (playlist === undefined) {
      throw new Error(`SOURCE has no playlist called "${playlistName}"`)
    }
    this.pendingChanges.set(playlist.id, changes)
  }

  refuseReads(path: string, status: number): void {
    this.refusedReads.set(path, status)
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    return Promise.resolve(this.response(request))
  }

  private response({ method, url, accessToken }: HttpRequest): HttpResponse {
    const requestUrl = new URL(url)
    const path = requestUrl.pathname.replace(/^\/v1/, '')
    if (isRemovedEndpoint(method, path)) {
      return refusal(410, 'removed-endpoint')
    }
    if (accessToken !== this.source.accessToken) {
      return refusal(401, 'unknown-token')
    }
    if (method !== 'GET') {
      return refusal(403, 'source-write')
    }
    return this.readResponse(path, requestUrl)
  }

  private readResponse(path: string, url: URL): HttpResponse {
    const refusedStatus = this.refusedReads.get(path)
    if (refusedStatus !== undefined) {
      return refusal(refusedStatus, 'refused-read')
    }
    if (path === '/me') {
      return { status: 200, body: { account_id: this.source.accountId, id: this.source.userId } }
    }
    if (path === '/me/playlists') {
      const playlists = this.source.playlists.map((playlist) => this.playlistBody(playlist))
      return pageOf(playlists, url, PLAYLISTS_MAXIMUM_LIMIT)
    }
    return libraryResponse(this.source.library, path, url) ?? this.playlistResponse(path, url)
  }

  private playlistResponse(path: string, url: URL): HttpResponse {
    const [, playlistId, items] = /^\/playlists\/([^/]+)(\/items)?$/.exec(path) ?? []
    const playlist = this.source.playlists.find(({ id }) => id === playlistId)
    if (playlist === undefined) {
      return refusal(404, 'not-found')
    }
    const response =
      items === undefined
        ? { status: 200, body: this.playlistBody(playlist) }
        : this.responseWithItems(playlist, url)
    return withSelectedFields(response, url.searchParams.get('fields'))
  }

  private playlistBody({ entries, ...details }: FakePlaylist): unknown {
    const versionNumber = this.versionNumbers.get(details.id) ?? 1
    return {
      ...details,
      snapshot_id: `${details.id}-version-${versionNumber}`,
      items: { total: entries.length },
    }
  }

  private responseWithItems({ id, entries }: FakePlaylist, url: URL): HttpResponse {
    if (Number(url.searchParams.get('offset') ?? 0) === 0) {
      this.applyPendingChange(id)
    }
    return pageOf(entries, url, ITEMS_MAXIMUM_LIMIT)
  }

  private applyPendingChange(playlistId: string): void {
    const pendingChanges = this.pendingChanges.get(playlistId) ?? 0
    if (pendingChanges > 0) {
      this.pendingChanges.set(playlistId, pendingChanges - 1)
      this.versionNumbers.set(playlistId, (this.versionNumbers.get(playlistId) ?? 1) + 1)
    }
  }
}
