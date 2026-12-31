import type { HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { field, listField, textField } from '../spotify/json-fields.ts'
import type { FakeAccount, FakeEntry, FakePlaylist } from './fake-account.ts'
import { playlistBody, playlistVersion } from './fake-playlists.ts'
import { pageOf, PLAYLISTS_MAXIMUM_LIMIT, refusal } from './fake-responses.ts'

const ADDED_ITEMS_MAXIMUM_LIMIT = 100

export class FakeDestination {
  private readonly account: FakeAccount
  private readonly knownEntries: ReadonlyMap<string, FakeEntry>
  private currentPlaylists: readonly FakePlaylist[]

  constructor(account: FakeAccount, knownEntries: ReadonlyMap<string, FakeEntry>) {
    this.account = account
    this.knownEntries = knownEntries
    this.currentPlaylists = account.playlists
  }

  playlists(): readonly FakePlaylist[] {
    return this.currentPlaylists
  }

  response({ method, body }: HttpRequest, path: string, url: URL): HttpResponse {
    if (path === '/me/playlists') {
      return method === 'POST' ? this.creationResponse(body) : this.playlistsResponse(url)
    }
    const [, playlistId] = /^\/playlists\/([^/]+)\/items$/.exec(path) ?? []
    const playlist = this.currentPlaylists.find(({ id }) => id === playlistId)
    return playlist === undefined || method !== 'POST'
      ? refusal(404, 'not-found')
      : this.additionResponse(playlist, listField(body, 'uris'))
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

  private additionResponse(playlist: FakePlaylist, uris: readonly unknown[]): HttpResponse {
    if (uris.length > ADDED_ITEMS_MAXIMUM_LIMIT) {
      return refusal(400, 'over-limit')
    }
    const addedEntries = uris.flatMap((uri) => this.knownEntries.get(String(uri)) ?? [])
    if (addedEntries.length < uris.length) {
      return refusal(400, 'unknown-item')
    }
    const changedPlaylist = { ...playlist, entries: [...playlist.entries, ...addedEntries] }
    this.currentPlaylists = this.currentPlaylists.map((current) =>
      current === playlist ? changedPlaylist : current,
    )
    const version = playlistVersion(playlist.id, changedPlaylist.entries.length)
    return { status: 201, body: { snapshot_id: version } }
  }
}
