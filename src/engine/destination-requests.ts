import type { SpotifyRequest } from '../spotify/spotify-request.ts'
import { decodedHtmlEntities } from './html-entities.ts'
import type { Playlist } from './snapshot-storage.ts'

export const ADDED_ENTRIES_LIMIT = 100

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
