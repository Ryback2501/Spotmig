import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { demoDestination } from './demo-destination.ts'
import type { EntriesChange } from './entry-changes.ts'
import type { FakeAccount, FakeEntry, FakePlaylist } from './fake-account.ts'
import { FakeDestination } from './fake-destination.ts'
import { FakeDestinationLibrary } from './fake-destination-library.ts'
import { libraryResponse } from './fake-library.ts'
import { playlistBody } from './fake-playlists.ts'
import {
  ITEMS_MAXIMUM_LIMIT,
  pageOf,
  PLAYLISTS_MAXIMUM_LIMIT,
  refusal,
  withSelectedFields,
} from './fake-responses.ts'
import { isRemovedEndpoint } from './removed-endpoints.ts'

function knownEntries(playlists: readonly FakePlaylist[]): ReadonlyMap<string, FakeEntry> {
  const entryByUri = new Map<string, FakeEntry>()
  for (const entry of playlists.flatMap(({ entries }) => entries)) {
    if (entry.item !== null && !entry.is_local) {
      entryByUri.set(entry.item.uri, entry)
    }
  }
  return entryByUri
}

export class FakeSpotify implements HttpClient {
  private readonly source: FakeAccount
  private readonly destinationAccessToken: string
  private readonly destination: FakeDestination
  private readonly destinationLibrary: FakeDestinationLibrary
  private readonly versionNumbers = new Map<string, number>()
  private readonly pendingChanges = new Map<string, number>()
  private readonly refusedReads = new Map<string, number>()

  constructor(source: FakeAccount, destination = demoDestination()) {
    this.source = source
    this.destinationAccessToken = destination.accessToken
    this.destination = new FakeDestination(destination, knownEntries(source.playlists))
    this.destinationLibrary = new FakeDestinationLibrary(new Set())
  }

  destinationPlaylists(): readonly FakePlaylist[] {
    return this.destination.playlists()
  }

  destinationLibraryUris(): readonly string[] {
    return this.destinationLibrary.savedUris()
  }

  leaveUnsaved(uris: readonly string[]): void {
    this.destinationLibrary.leaveUnsaved(uris)
  }

  changeBeforeReadBack(playlistName: string, entriesChange: EntriesChange): void {
    this.destination.changeBeforeReadBack(playlistName, entriesChange)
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

  private response(request: HttpRequest): HttpResponse {
    const { method, url, accessToken } = request
    const requestUrl = new URL(url)
    const path = requestUrl.pathname.replace(/^\/v1/, '')
    if (isRemovedEndpoint(method, path)) {
      return refusal(410, 'removed-endpoint')
    }
    if (accessToken === this.destinationAccessToken) {
      return this.destination.response(request, path, requestUrl)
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
      const playlists = this.source.playlists.map((playlist) => this.sourcePlaylistBody(playlist))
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
        ? { status: 200, body: this.sourcePlaylistBody(playlist) }
        : this.responseWithItems(playlist, url)
    return withSelectedFields(response, url)
  }

  private sourcePlaylistBody(playlist: FakePlaylist): unknown {
    return playlistBody(playlist, this.versionNumbers.get(playlist.id) ?? 1)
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
