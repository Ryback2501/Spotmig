import type {
  AccountRequest,
  HttpClient,
  HttpRequest,
  HttpResponse,
} from '../spotify/http-client.ts'
import { demoDestination } from './demo-destination.ts'
import { demoOtherAccount } from './demo-other-account.ts'
import type { EntriesChange } from './entry-changes.ts'
import type { FakeAccount, FakePlaylist } from './fake-account.ts'
import { FakeDestination } from './fake-destination.ts'
import { FakeDestinationLibrary } from './fake-destination-library.ts'
import { libraryResponse } from './fake-library.ts'
import { playlistBody } from './fake-playlists.ts'
import {
  accountResponse,
  ITEMS_MAXIMUM_LIMIT,
  pageOf,
  PLAYLISTS_MAXIMUM_LIMIT,
  refusal,
  withSelectedFields,
} from './fake-responses.ts'
import { knownEntries, knownUris } from './known-items.ts'
import { isRemovedEndpoint } from './removed-endpoints.ts'

export class FakeSpotify implements HttpClient {
  private readonly source: FakeAccount
  private readonly otherAccount = demoOtherAccount()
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
    this.destinationLibrary = new FakeDestinationLibrary(knownUris(source))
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

  refuseAddition(playlistName: string, uri: string): void {
    this.destination.refuseAddition(playlistName, uri)
  }

  refuseSave(uri: string): void {
    this.destinationLibrary.refuseSave(uri)
  }

  acceptRefusedItems(): void {
    this.destination.acceptRefusedItems()
    this.destinationLibrary.acceptRefusedItems()
  }

  createDestinationPlaylist(playlistName: string): void {
    this.destination.createEmptyPlaylist(playlistName)
  }

  changeBeforeReadBack(playlistName: string, entriesChange: EntriesChange): void {
    this.destination.changeBeforeReadBack(playlistName, entriesChange)
  }

  editDestination(playlistName: string, entriesChange: EntriesChange): void {
    this.destination.edit(playlistName, entriesChange)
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

  repeatWrites(writes: readonly AccountRequest[]): void {
    for (const write of writes) {
      const { status } = this.response({ ...write, accessToken: this.destinationAccessToken })
      if (status >= 300) {
        throw new Error(`repeating ${write.method} ${write.url} failed with status ${status}`)
      }
    }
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
      return path.startsWith('/me/library')
        ? this.destinationLibrary.response(request, path, requestUrl)
        : this.destination.response(request, path, requestUrl)
    }
    const account = [this.source, this.otherAccount].find(
      (readableAccount) => readableAccount.accessToken === accessToken,
    )
    if (account === undefined) {
      return refusal(401, 'unknown-token')
    }
    if (method !== 'GET') {
      return refusal(403, 'source-write')
    }
    return this.readResponse(account, path, requestUrl)
  }

  private readResponse(account: FakeAccount, path: string, url: URL): HttpResponse {
    const refusedStatus = this.refusedReads.get(path)
    if (refusedStatus !== undefined) {
      return refusal(refusedStatus, 'refused-read')
    }
    if (path === '/me') {
      return accountResponse(account)
    }
    if (path === '/me/playlists') {
      const playlists = account.playlists.map((playlist) => this.versionedPlaylistBody(playlist))
      return pageOf(playlists, url, PLAYLISTS_MAXIMUM_LIMIT)
    }
    return libraryResponse(account.library, path, url) ?? this.playlistResponse(account, path, url)
  }

  private playlistResponse({ playlists }: FakeAccount, path: string, url: URL): HttpResponse {
    const [, playlistId, items] = /^\/playlists\/([^/]+)(\/items)?$/.exec(path) ?? []
    const playlist = playlists.find(({ id }) => id === playlistId)
    if (playlist === undefined) {
      return refusal(404, 'not-found')
    }
    const response =
      items === undefined
        ? { status: 200, body: this.versionedPlaylistBody(playlist) }
        : this.responseWithItems(playlist, url)
    return withSelectedFields(response, url)
  }

  private versionedPlaylistBody(playlist: FakePlaylist): unknown {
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
