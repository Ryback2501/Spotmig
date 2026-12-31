import type { Selection } from '../../src/engine/selection.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import { CATEGORY_NAMES, type CategoryName } from '../../src/engine/source-snapshot.ts'

const LISTED_VALUE = /(?:^|,)(playlists:"[^"]*"(?=,|$)|[^,]*)/g
const PLAYLIST_NAME_PREFIX = 'playlists:'
const EVERY_PLAYLIST_VALUES: ReadonlySet<string> = new Set(['playlists', 'all'])
const CATEGORY_NAMES_BY_VALUE = new Map<string, readonly CategoryName[]>([
  ['playlists', []],
  ['liked', ['likedSongs']],
  ['albums', ['albums']],
  ['artists', ['artists']],
  ['followed', ['followedPlaylists']],
  ['podcasts', ['podcasts']],
  ['episodes', ['episodes']],
  ['audiobooks', ['audiobooks']],
  ['library', CATEGORY_NAMES],
  ['all', CATEGORY_NAMES],
  ['none', []],
])

export function categoryNameOf(value: string): CategoryName | undefined {
  const names = CATEGORY_NAMES_BY_VALUE.get(value) ?? []
  return names.length === 1 ? names[0] : undefined
}

function playlistIdsNamed(
  playlistName: string,
  ownedPlaylists: readonly SnapshotPlaylist[],
): readonly string[] {
  if (playlistName === '') {
    throw new Error('--select has an empty playlist name')
  }
  const namedPlaylists = ownedPlaylists.filter(({ playlist }) => playlist.name === playlistName)
  if (namedPlaylists.length === 0) {
    throw new Error(`the snapshot has no owned playlist called "${playlistName}"`)
  }
  return namedPlaylists.map(({ playlist }) => playlist.id)
}

function playlistIds(
  value: string,
  ownedPlaylists: readonly SnapshotPlaylist[],
): readonly string[] {
  if (value.startsWith(PLAYLIST_NAME_PREFIX)) {
    const playlistName = value.slice(PLAYLIST_NAME_PREFIX.length).replace(/^"(.*)"$/, '$1')
    return playlistIdsNamed(playlistName, ownedPlaylists)
  }
  return EVERY_PLAYLIST_VALUES.has(value) ? ownedPlaylists.map(({ playlist }) => playlist.id) : []
}

function categoryNames(value: string): readonly CategoryName[] {
  if (value.startsWith(PLAYLIST_NAME_PREFIX)) {
    return []
  }
  const names = CATEGORY_NAMES_BY_VALUE.get(value)
  if (names === undefined) {
    const knownValues = [...CATEGORY_NAMES_BY_VALUE.keys(), 'playlists:"<name>"'].join(', ')
    throw new Error(`--select does not know "${value}"; it takes ${knownValues}`)
  }
  return names
}

function listedValues(text: string): readonly string[] {
  const values = [...new Set([...text.matchAll(LISTED_VALUE)].map(([, value = '']) => value))]
  if (values.includes('')) {
    throw new Error(`--select has an empty value in "${text}"`)
  }
  if (values.includes('none') && values.length > 1) {
    throw new Error(`--select cannot combine "none" with another value, as in "${text}"`)
  }
  return values
}

export function selectionFrom(text: string, playlists: readonly SnapshotPlaylist[]): Selection {
  const ownedPlaylists = playlists.filter(({ kind }) => kind !== 'to-follow')
  const values = listedValues(text)
  return {
    categoryNames: new Set(values.flatMap(categoryNames)),
    playlistIds: new Set(values.flatMap((value) => playlistIds(value, ownedPlaylists))),
  }
}
