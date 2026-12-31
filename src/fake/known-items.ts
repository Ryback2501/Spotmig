import type { FakeAccount, FakeEntry, FakePlaylist } from './fake-account.ts'

export function knownEntries(playlists: readonly FakePlaylist[]): ReadonlyMap<string, FakeEntry> {
  const entryByUri = new Map<string, FakeEntry>()
  for (const entry of playlists.flatMap(({ entries }) => entries)) {
    if (entry.item !== null && !entry.is_local) {
      entryByUri.set(entry.item.uri, entry)
    }
  }
  return entryByUri
}

export function knownUris({ userId, playlists, library }: FakeAccount): ReadonlySet<string> {
  const libraryItems = [
    ...library.tracks.flatMap(({ track }) => track ?? []),
    ...library.albums.map(({ album }) => album),
    ...library.artists,
    ...library.shows.map(({ show }) => show),
    ...library.episodes.map(({ episode }) => episode),
    ...library.audiobooks,
  ]
  const followedPlaylists = playlists.filter(({ owner }) => owner.id !== userId)
  return new Set([
    ...knownEntries(playlists).keys(),
    ...libraryItems.map(({ uri }) => uri),
    ...followedPlaylists.map(({ id }) => `spotify:playlist:${id}`),
  ])
}
