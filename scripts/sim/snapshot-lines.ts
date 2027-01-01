import { migratableCount, type SnapshotEntry } from '../../src/engine/snapshot-entries.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { LibraryItem, PlaylistEntry, PlaylistItem } from '../../src/engine/snapshot-storage.ts'
import type { CategoryName, SnapshotCategory } from '../../src/engine/source-snapshot.ts'

export const CATEGORY_LABELS: Readonly<Record<CategoryName, string>> = {
  likedSongs: 'Liked Songs',
  albums: 'Albums',
  artists: 'Artists',
  followedPlaylists: 'Followed playlists',
  podcasts: 'Podcasts',
  episodes: 'Episodes',
  audiobooks: 'Audiobooks',
}

function countsLine(name: string, entries: readonly SnapshotEntry[]): string {
  const migratableEntryCount = migratableCount(entries)
  const skippedEntryCount = entries.length - migratableEntryCount
  return `${name}: ${entries.length} entries, ${migratableEntryCount} migratable, ${skippedEntryCount} skipped`
}

export function playlistLine(snapshotPlaylist: SnapshotPlaylist): string {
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

export function categoryLine(name: CategoryName, { status, entries }: SnapshotCategory): string {
  const label = CATEGORY_LABELS[name]
  return status === 'unavailable' ? `${label}: unavailable` : countsLine(label, entries)
}

export function itemText(item: PlaylistItem | LibraryItem | null): string {
  return item === null
    ? '(unavailable item)'
    : `${item.name ?? '(no name)'} - ${item.artists.join(', ') || '-'}`
}

export function entryLine({ position, item, skipReason }: PlaylistEntry): string {
  const typeColumn = item === null ? '' : `${item.type.padEnd(7)}  `
  const skipMark = skipReason === null ? '' : ` [${skipReason}]`
  return `${String(position).padStart(3)}  ${typeColumn}${itemText(item)}${skipMark}`
}
