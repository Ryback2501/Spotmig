import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { CategoryEntry, PlaylistEntry } from '../../src/engine/snapshot-storage.ts'
import type {
  CategoryName,
  SnapshotCategory,
  SourceSnapshot,
} from '../../src/engine/source-snapshot.ts'

type SnapshotEntry = PlaylistEntry | CategoryEntry

const CATEGORY_LABELS: readonly (readonly [CategoryName, string])[] = [
  ['likedSongs', 'Liked Songs'],
  ['albums', 'Albums'],
  ['artists', 'Artists'],
  ['followedPlaylists', 'Followed playlists'],
  ['podcasts', 'Podcasts'],
  ['episodes', 'Episodes'],
  ['audiobooks', 'Audiobooks'],
]

function skippedEntries(entries: readonly SnapshotEntry[]): readonly SnapshotEntry[] {
  return entries.filter((entry) => entry.skipReason !== null)
}

function countsLine(name: string, entries: readonly SnapshotEntry[]): string {
  const skippedCount = skippedEntries(entries).length
  const migratableCount = entries.length - skippedCount
  return `${name}: ${entries.length} entries, ${migratableCount} migratable, ${skippedCount} skipped`
}

function skippedEntryLines(entries: readonly SnapshotEntry[]): readonly string[] {
  return skippedEntries(entries).map(
    ({ position, skipReason }) => `    position ${position}: ${skipReason}`,
  )
}

function playlistLine(snapshotPlaylist: SnapshotPlaylist): string {
  const { name } = snapshotPlaylist.playlist
  switch (snapshotPlaylist.kind) {
    case 'to-follow':
      return `${name}: to follow`
    case 'skipped':
      return `${name}: skipped (${snapshotPlaylist.reason})`
    case 'to-copy':
      return countsLine(name, snapshotPlaylist.entries)
  }
}

function playlistEntries(snapshotPlaylist: SnapshotPlaylist): readonly PlaylistEntry[] {
  return snapshotPlaylist.kind === 'to-copy' ? snapshotPlaylist.entries : []
}

function categoryLine(label: string, { status, entries }: SnapshotCategory): string {
  return status === 'unavailable' ? `${label}: unavailable` : countsLine(label, entries)
}

function entryLine({ position, item, skipReason }: PlaylistEntry): string {
  const description =
    item === null
      ? '(unavailable item)'
      : `${item.type.padEnd(7)}  ${item.name} - ${item.artists.join(', ') || '-'}`
  const skipMark = skipReason === null ? '' : ` [${skipReason}]`
  return `${String(position).padStart(3)}  ${description}${skipMark}`
}

export function summaryLines({ playlists, categories }: SourceSnapshot): readonly string[] {
  const followedCount = playlists.filter(({ kind }) => kind === 'to-follow').length
  const ownedCount = playlists.length - followedCount
  return [
    `SOURCE playlists: ${ownedCount} owned, ${followedCount} followed`,
    ...playlists.flatMap((playlist) => [
      `- ${playlistLine(playlist)}`,
      ...skippedEntryLines(playlistEntries(playlist)),
    ]),
    ...CATEGORY_LABELS.flatMap(([name, label]) => [
      `- ${categoryLine(label, categories[name])}`,
      ...skippedEntryLines(categories[name].entries),
    ]),
  ]
}

export function entryLines(
  playlists: readonly SnapshotPlaylist[],
  playlistName: string,
): readonly string[] {
  const shownPlaylist = playlists.find(({ playlist }) => playlist.name === playlistName)
  if (shownPlaylist === undefined) {
    throw new Error(`the snapshot has no playlist called "${playlistName}"`)
  }
  return [playlistLine(shownPlaylist), ...playlistEntries(shownPlaylist).map(entryLine)]
}
