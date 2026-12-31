import type { SpotifyRequest } from '../spotify/spotify-request.ts'

export const PLAYLISTS_LIMIT = 50
export const ENTRIES_LIMIT = 100

const ITEM_FIELDS = 'type,uri,name,artists(name),images(url,width),album(images(url,width))'
const ENTRY_PAGE_FIELDS = `next,items(is_local,item(${ITEM_FIELDS}))`

export function playlistPageRequest(offset: number): SpotifyRequest {
  return {
    method: 'GET',
    path: '/me/playlists',
    query: { limit: String(PLAYLISTS_LIMIT), offset: String(offset) },
  }
}

export function entryPageRequest(playlistId: string, offset: number): SpotifyRequest {
  return {
    method: 'GET',
    path: `/playlists/${playlistId}/items`,
    query: {
      limit: String(ENTRIES_LIMIT),
      offset: String(offset),
      additional_types: 'track,episode',
      fields: ENTRY_PAGE_FIELDS,
    },
  }
}

export function unconfirmedEntriesRequest(
  playlistId: string,
  confirmedCount: number,
): SpotifyRequest {
  const { query, ...request } = entryPageRequest(playlistId, confirmedCount)
  return { ...request, query: { ...query, fields: `total,${ENTRY_PAGE_FIELDS}` } }
}

export function versionRequest(playlistId: string): SpotifyRequest {
  return { method: 'GET', path: `/playlists/${playlistId}`, query: { fields: 'snapshot_id' } }
}
