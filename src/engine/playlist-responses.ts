import { field, listField, textField } from '../spotify/json-fields.ts'
import { ENTRIES_LIMIT, PLAYLISTS_LIMIT } from './playlist-requests.ts'
import type {
  Page,
  Playlist,
  PlaylistEntry,
  PlaylistItem,
  SourceAccount,
} from './snapshot-storage.ts'

const MINIMUM_COVER_WIDTH = 64

interface CoverImage {
  readonly url: string
  readonly width: number
}

function coverImage(image: unknown): CoverImage {
  const width = field(image, 'width')
  return { url: textField(image, 'url'), width: typeof width === 'number' ? width : 0 }
}

function coverUrl(images: unknown): string | null {
  const coverImages = Array.isArray(images) ? images.map(coverImage) : []
  const [smallestWideEnough] = coverImages
    .filter(({ width }) => width >= MINIMUM_COVER_WIDTH)
    .toSorted((one, other) => one.width - other.width)
  return (smallestWideEnough ?? coverImages[0])?.url ?? null
}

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

function track(body: unknown): PlaylistItem {
  return {
    uri: textField(body, 'uri'),
    type: 'track',
    name: textField(body, 'name'),
    artists: listField(body, 'artists').map((artist) => textField(artist, 'name')),
    coverUrl: coverUrl(field(field(body, 'album'), 'images')),
  }
}

function episode(body: unknown): PlaylistItem {
  return {
    uri: textField(body, 'uri'),
    type: 'episode',
    name: textField(body, 'name'),
    artists: [],
    coverUrl: coverUrl(field(body, 'images')),
  }
}

function playlistEntry(body: unknown, position: number): PlaylistEntry {
  const itemBody = field(body, 'item')
  if (itemBody === null) {
    return { position, item: null, skipReason: 'unavailable' }
  }
  const item = field(itemBody, 'type') === 'episode' ? episode(itemBody) : track(itemBody)
  return { position, item, skipReason: field(body, 'is_local') === true ? 'local-file' : null }
}

function hasNextPage(body: unknown): boolean {
  return field(body, 'next') !== null && textField(body, 'next') !== ''
}

export function sourceAccount(body: unknown): SourceAccount {
  return { accountId: textField(body, 'account_id'), userId: textField(body, 'id') }
}

export function playlistPage(body: unknown, offset: number): Page<Playlist> {
  return {
    values: listField(body, 'items').map(playlist),
    nextOffset: hasNextPage(body) ? offset + PLAYLISTS_LIMIT : null,
  }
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
