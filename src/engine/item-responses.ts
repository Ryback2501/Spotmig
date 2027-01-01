import { field, listField, textField } from '../spotify/json-fields.ts'
import type { PlaylistItem } from './snapshot-storage.ts'

const MINIMUM_COVER_WIDTH = 64

interface CoverImage {
  readonly url: string
  readonly width: number
}

function coverImage(image: unknown): CoverImage {
  const width = field(image, 'width')
  return { url: textField(image, 'url'), width: typeof width === 'number' ? width : 0 }
}

export function coverUrl(images: unknown): string | null {
  const coverImages = Array.isArray(images) ? images.map(coverImage) : []
  const [smallestWideEnough] = coverImages
    .filter(({ width }) => width >= MINIMUM_COVER_WIDTH)
    .toSorted((one, other) => one.width - other.width)
  return (smallestWideEnough ?? coverImages[0])?.url ?? null
}

function nameIn(body: unknown): string | null {
  const name = field(body, 'name') === null ? '' : textField(body, 'name')
  return name.trim() === '' ? null : name
}

export function namesIn(body: unknown, listName: string): readonly string[] {
  return listField(body, listName).map((named) => textField(named, 'name'))
}

export function trackItem(body: unknown): PlaylistItem {
  return {
    uri: textField(body, 'uri'),
    type: 'track',
    name: textField(body, 'name'),
    artists: namesIn(body, 'artists'),
    coverUrl: coverUrl(field(field(body, 'album'), 'images')),
  }
}

export function localFileItem(body: unknown): PlaylistItem {
  return {
    uri: textField(body, 'uri'),
    type: 'track',
    name: nameIn(body),
    artists: listField(body, 'artists').flatMap((artist) => nameIn(artist) ?? []),
    coverUrl: coverUrl(field(field(body, 'album'), 'images')),
  }
}

export function episodeItem(body: unknown): PlaylistItem {
  return {
    uri: textField(body, 'uri'),
    type: 'episode',
    name: textField(body, 'name'),
    artists: [],
    coverUrl: coverUrl(field(body, 'images')),
  }
}
