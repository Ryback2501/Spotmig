import type { HttpResponse } from '../spotify/http-client.ts'
import type { FakeArtist, FakeLibrary } from './fake-account.ts'
import { DEFAULT_LIMIT, pageOf, refusal } from './fake-responses.ts'

const LIBRARY_MAXIMUM_LIMIT = 50

function artistsResponse(artists: readonly FakeArtist[], url: URL): HttpResponse {
  const limit = Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT)
  if (limit > LIBRARY_MAXIMUM_LIMIT) {
    return refusal(400, 'over-limit')
  }
  const after = url.searchParams.get('after')
  const start = after === null ? 0 : artists.findIndex(({ id }) => id === after) + 1
  const items = artists.slice(start, start + limit)
  const lastId = start + limit < artists.length ? (items.at(-1)?.id ?? null) : null
  const nextUrl = new URL(url)
  nextUrl.searchParams.set('after', lastId ?? '')
  const next = lastId === null ? null : nextUrl.href
  const page = { items, limit, total: artists.length, next, cursors: { after: lastId } }
  return { status: 200, body: { artists: page } }
}

export function libraryResponse(
  library: FakeLibrary,
  path: string,
  url: URL,
): HttpResponse | undefined {
  const savedEntries = new Map<string, readonly unknown[]>([
    ['/me/tracks', library.tracks],
    ['/me/albums', library.albums],
    ['/me/shows', library.shows],
    ['/me/episodes', library.episodes],
    ['/me/audiobooks', library.audiobooks],
  ]).get(path)
  if (savedEntries !== undefined) {
    return pageOf(savedEntries, url, LIBRARY_MAXIMUM_LIMIT)
  }
  return path === '/me/following' ? artistsResponse(library.artists, url) : undefined
}
