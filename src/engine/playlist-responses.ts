import { field, listField, optionalField, textField } from '../spotify/json-fields.ts'
import { coverUrl, episodeItem, localFileItem, trackItem } from './item-responses.ts'
import { ENTRIES_LIMIT, PLAYLISTS_LIMIT } from './playlist-requests.ts'
import type { Page, Playlist, PlaylistEntry } from './snapshot-storage.ts'

function playlist(body: unknown): Playlist {
  const owner = field(body, 'owner')
  const ownerId = textField(owner, 'id')
  const ownerName = field(owner, 'display_name')
  const description = field(body, 'description')
  return {
    id: textField(body, 'id'),
    name: textField(body, 'name'),
    description: typeof description === 'string' ? description : '',
    isPublic: field(body, 'public') === true,
    isCollaborative: field(body, 'collaborative') === true,
    owner: { id: ownerId, name: typeof ownerName === 'string' ? ownerName : ownerId },
    coverUrl: coverUrl(field(body, 'images')),
    version: textField(body, 'snapshot_id'),
  }
}

function isEmptyPlaylist(body: unknown): boolean {
  return optionalField(field(body, 'items'), 'total') === 0
}

function playlistEntry(body: unknown, position: number): PlaylistEntry {
  const itemBody = field(body, 'item')
  if (itemBody === null) {
    return { position, item: null, skipReason: 'unavailable' }
  }
  if (field(body, 'is_local') === true) {
    return { position, item: localFileItem(itemBody), skipReason: 'local-file' }
  }
  const item = field(itemBody, 'type') === 'episode' ? episodeItem(itemBody) : trackItem(itemBody)
  return { position, item, skipReason: null }
}

export function hasNextPage(body: unknown): boolean {
  return field(body, 'next') !== null && textField(body, 'next') !== ''
}

export function playlistPage(body: unknown, offset: number): Page<Playlist> {
  return {
    values: listField(body, 'items').map(playlist),
    nextOffset: hasNextPage(body) ? offset + PLAYLISTS_LIMIT : null,
  }
}

export function emptyPlaylistPage(body: unknown, offset: number): Page<Playlist> {
  const emptyBodies = listField(body, 'items').filter(isEmptyPlaylist)
  return { ...playlistPage(body, offset), values: emptyBodies.map(playlist) }
}

export function entryPage(body: unknown, offset: number): Page<PlaylistEntry> {
  return {
    values: listField(body, 'items').map((entry, index) => playlistEntry(entry, offset + index)),
    nextOffset: hasNextPage(body) ? offset + ENTRIES_LIMIT : null,
  }
}

export function playlistVersion(body: unknown): string {
  return textField(body, 'snapshot_id')
}
