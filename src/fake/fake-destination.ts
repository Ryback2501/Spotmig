import type { HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { field, listField, optionalField, textField } from '../spotify/json-fields.ts'
import type { EntriesChange } from './entry-changes.ts'
import type { FakeAccount, FakeEntry, FakePlaylist } from './fake-account.ts'
import { playlistBody, playlistVersion } from './fake-playlists.ts'
import {
  accountResponse,
  ITEMS_MAXIMUM_LIMIT,
  pageOf,
  PLAYLISTS_MAXIMUM_LIMIT,
  refusal,
  withSelectedFields,
} from './fake-responses.ts'

const ADDED_ITEMS_MAXIMUM_LIMIT = 100

function asksForTotal(url: URL): boolean {
  return (url.searchParams.get('fields') ?? '').split(',').includes('total')
}

export class FakeDestination {
  private readonly account: FakeAccount
  private readonly knownEntries: ReadonlyMap<string, FakeEntry>
  private readonly pendingChanges = new Map<string, readonly EntriesChange[]>()
  private readonly refusedAdditions = new Map<string, ReadonlySet<string>>()
  private currentPlaylists: readonly FakePlaylist[]

  constructor(account: FakeAccount, knownEntries: ReadonlyMap<string, FakeEntry>) {
    this.account = account
    this.knownEntries = knownEntries
    this.currentPlaylists = account.playlists
  }

  playlists(): readonly FakePlaylist[] {
    return this.currentPlaylists
  }

  createEmptyPlaylist(playlistName: string): void {
    this.creationResponse({ name: playlistName })
  }

  changeBeforeReadBack(playlistName: string, entriesChange: EntriesChange): void {
    const earlierChanges = this.pendingChanges.get(playlistName) ?? []
    this.pendingChanges.set(playlistName, [...earlierChanges, entriesChange])
  }

  refuseAddition(playlistName: string, uri: string): void {
    const refusedUris = this.refusedAdditions.get(playlistName) ?? []
    this.refusedAdditions.set(playlistName, new Set([...refusedUris, uri]))
  }

  acceptRefusedItems(): void {
    this.refusedAdditions.clear()
  }

  edit(playlistName: string, entriesChange: EntriesChange): void {
    const playlist = this.currentPlaylists.findLast(({ name }) => name === playlistName)
    if (playlist === undefined) {
      throw new Error(`DESTINATION has no playlist called "${playlistName}"`)
    }
    this.replaceEntries(playlist, entriesChange(playlist.entries))
  }

  response({ method, body }: HttpRequest, path: string, url: URL): HttpResponse {
    if (method === 'GET' && path === '/me') {
      return accountResponse(this.account)
    }
    if (path === '/me/playlists') {
      return method === 'POST' ? this.creationResponse(body) : this.playlistsResponse(url)
    }
    const [, playlistId] = /^\/playlists\/([^/]+)\/items$/.exec(path) ?? []
    const playlist = this.currentPlaylists.find(({ id }) => id === playlistId)
    if (playlist === undefined || (method !== 'GET' && method !== 'POST')) {
      return refusal(404, 'not-found')
    }
    return method === 'GET'
      ? this.itemsResponse(playlist, url)
      : this.additionResponse(playlist, body)
  }

  private playlistsResponse(url: URL): HttpResponse {
    const bodies = this.currentPlaylists.map((playlist) =>
      playlistBody(playlist, playlist.entries.length),
    )
    return pageOf(bodies, url, PLAYLISTS_MAXIMUM_LIMIT)
  }

  private creationResponse(body: unknown): HttpResponse {
    const { userId } = this.account
    const description = field(body, 'description')
    const playlist: FakePlaylist = {
      id: `${userId}-${this.currentPlaylists.length + 1}`,
      name: textField(body, 'name'),
      description: typeof description === 'string' ? description : '',
      public: field(body, 'public') !== false,
      collaborative: field(body, 'collaborative') === true,
      owner: { id: userId, display_name: userId },
      images: [],
      entries: [],
    }
    this.currentPlaylists = [...this.currentPlaylists, playlist]
    return { status: 201, body: playlistBody(playlist, 0) }
  }

  private additionResponse(playlist: FakePlaylist, body: unknown): HttpResponse {
    const uris = listField(body, 'uris').map(String)
    const position = optionalField(body, 'position') ?? playlist.entries.length
    const refusalReason = this.refusalReason(playlist, uris, position)
    if (refusalReason !== null) {
      return refusal(400, refusalReason)
    }
    const addedEntries = uris.flatMap((uri) => this.knownEntries.get(uri) ?? [])
    const entries = playlist.entries.toSpliced(Number(position), 0, ...addedEntries)
    this.replaceEntries(playlist, entries)
    return { status: 201, body: { snapshot_id: playlistVersion(playlist.id, entries.length) } }
  }

  private refusalReason(
    playlist: FakePlaylist,
    uris: readonly string[],
    position: unknown,
  ): string | null {
    if (uris.length > ADDED_ITEMS_MAXIMUM_LIMIT) {
      return 'over-limit'
    }
    if (uris.some((uri) => !this.knownEntries.has(uri))) {
      return 'unknown-item'
    }
    if (uris.some((uri) => this.refusedAdditions.get(playlist.name)?.has(uri))) {
      return 'refused-item'
    }
    return Number(position) > playlist.entries.length ? 'wrong-position' : null
  }

  private itemsResponse(playlist: FakePlaylist, url: URL): HttpResponse {
    return asksForTotal(url)
      ? this.pageResponse(playlist.entries, url)
      : this.readBackResponse(playlist, url)
  }

  private readBackResponse(playlist: FakePlaylist, url: URL): HttpResponse {
    const pendingChanges = this.pendingChanges.get(playlist.name) ?? []
    this.pendingChanges.delete(playlist.name)
    const entries = pendingChanges.reduce((current, change) => change(current), playlist.entries)
    this.replaceEntries(playlist, entries)
    return this.pageResponse(entries, url)
  }

  private pageResponse(entries: readonly FakeEntry[], url: URL): HttpResponse {
    return withSelectedFields(pageOf(entries, url, ITEMS_MAXIMUM_LIMIT), url)
  }

  private replaceEntries(playlist: FakePlaylist, entries: readonly FakeEntry[]): void {
    this.currentPlaylists = this.currentPlaylists.map((current) =>
      current === playlist ? { ...playlist, entries } : current,
    )
  }
}
