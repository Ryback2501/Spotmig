import { field, listField, textField } from '../spotify/json-fields.ts'
import type { SpotifyRequest } from '../spotify/spotify-request.ts'
import { coverUrl, episodeItem, namesIn, trackItem } from './item-responses.ts'
import { hasNextPage } from './playlist-responses.ts'
import type {
  CategoryEntry,
  CategoryPage,
  LibraryItem,
  ReadCategoryName,
} from './snapshot-storage.ts'

const CATEGORY_LIMIT = 50

type ItemReader = (body: unknown) => LibraryItem
type EntryReader = (body: unknown, position: number) => CategoryEntry

export interface LibraryCategory {
  readonly name: ReadCategoryName
  readonly canBeUnavailable: boolean
  request(start: string | undefined): SpotifyRequest
  page(body: unknown, start: string | undefined, earlierEntryCount: number): CategoryPage
}

function itemWithImages(
  body: unknown,
  type: LibraryItem['type'],
  artists: readonly string[],
): LibraryItem {
  return {
    uri: textField(body, 'uri'),
    type,
    name: textField(body, 'name'),
    artists,
    coverUrl: coverUrl(field(body, 'images')),
  }
}

function albumItem(body: unknown): LibraryItem {
  return itemWithImages(body, 'album', namesIn(body, 'artists'))
}

function artistItem(body: unknown): LibraryItem {
  return itemWithImages(body, 'artist', [])
}

function showItem(body: unknown): LibraryItem {
  const publisher = field(body, 'publisher')
  return itemWithImages(body, 'show', typeof publisher === 'string' ? [publisher] : [])
}

function audiobookItem(body: unknown): LibraryItem {
  return itemWithImages(body, 'audiobook', namesIn(body, 'authors'))
}

function categoryEntry(
  position: number,
  item: LibraryItem | null,
  addedAt: string | null,
): CategoryEntry {
  return { position, item, skipReason: item === null ? 'unavailable' : null, addedAt }
}

function datedEntryReader(itemFieldName: string, itemReader: ItemReader): EntryReader {
  return (body, position) => {
    const itemBody = field(body, itemFieldName)
    const item = itemBody === null ? null : itemReader(itemBody)
    return categoryEntry(position, item, textField(body, 'added_at'))
  }
}

function undatedEntryReader(itemReader: ItemReader): EntryReader {
  return (body, position) => categoryEntry(position, body === null ? null : itemReader(body), null)
}

function entriesFrom(
  bodies: readonly unknown[],
  firstPosition: number,
  entryReader: EntryReader,
): readonly CategoryEntry[] {
  return bodies.map((body, index) => entryReader(body, firstPosition + index))
}

function categoryByOffset(
  name: ReadCategoryName,
  path: string,
  entryReader: EntryReader,
): LibraryCategory {
  return {
    name,
    canBeUnavailable: false,
    request: (start = '0') => ({
      method: 'GET',
      path,
      query: { limit: String(CATEGORY_LIMIT), offset: start },
    }),
    page: (body, start = '0') => ({
      entries: entriesFrom(listField(body, 'items'), Number(start), entryReader),
      nextStart: hasNextPage(body) ? String(Number(start) + CATEGORY_LIMIT) : null,
    }),
  }
}

const ARTISTS: LibraryCategory = {
  name: 'artists',
  canBeUnavailable: false,
  request: (start) => ({
    method: 'GET',
    path: '/me/following',
    query: {
      type: 'artist',
      limit: String(CATEGORY_LIMIT),
      ...(start === undefined ? {} : { after: start }),
    },
  }),
  page: (body, _start, earlierEntryCount) => {
    const artists = field(body, 'artists')
    return {
      entries: entriesFrom(
        listField(artists, 'items'),
        earlierEntryCount,
        undatedEntryReader(artistItem),
      ),
      nextStart: hasNextPage(artists) ? textField(field(artists, 'cursors'), 'after') : null,
    }
  },
}

export const LIBRARY_CATEGORIES: readonly LibraryCategory[] = [
  categoryByOffset('likedSongs', '/me/tracks', datedEntryReader('track', trackItem)),
  categoryByOffset('albums', '/me/albums', datedEntryReader('album', albumItem)),
  ARTISTS,
  {
    ...categoryByOffset('podcasts', '/me/shows', datedEntryReader('show', showItem)),
    canBeUnavailable: true,
  },
  {
    ...categoryByOffset('episodes', '/me/episodes', datedEntryReader('episode', episodeItem)),
    canBeUnavailable: true,
  },
  {
    ...categoryByOffset('audiobooks', '/me/audiobooks', undatedEntryReader(audiobookItem)),
    canBeUnavailable: true,
  },
]
