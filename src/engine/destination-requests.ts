import type { SpotifyRequest } from '../spotify/spotify-request.ts'
import { decodedHtmlEntities } from './html-entities.ts'
import type { Playlist } from './snapshot-storage.ts'

export const ADDED_ENTRIES_LIMIT = 100
export const SAVED_ITEMS_LIMIT = 40

export function creationRequest(playlist: Playlist): SpotifyRequest {
  const { name, isPublic, isCollaborative } = playlist
  const description = decodedHtmlEntities(playlist.description)
  const details = { name, public: isPublic && !isCollaborative, collaborative: isCollaborative }
  return {
    method: 'POST',
    path: '/me/playlists',
    body: description === '' ? details : { ...details, description },
  }
}

export function additionRequest(playlistId: string, uris: readonly string[]): SpotifyRequest {
  return { method: 'POST', path: `/playlists/${playlistId}/items`, body: { uris } }
}

export function insertionRequest(
  playlistId: string,
  uri: string,
  position: number,
): SpotifyRequest {
  return {
    method: 'POST',
    path: `/playlists/${playlistId}/items`,
    body: { uris: [uri], position },
  }
}

export function saveRequest(uris: readonly string[]): SpotifyRequest {
  return { method: 'PUT', path: '/me/library', query: { uris: uris.join(',') } }
}

export function containsRequest(uris: readonly string[]): SpotifyRequest {
  return { method: 'GET', path: '/me/library/contains', query: { uris: uris.join(',') } }
}
