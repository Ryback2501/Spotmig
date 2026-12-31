import type { SnapshotEntry } from '../../src/engine/snapshot-entries.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { PlaylistEntry } from '../../src/engine/snapshot-storage.ts'
import { CATEGORY_NAMES, type SourceSnapshot } from '../../src/engine/source-snapshot.ts'
import { categoryLine, playlistLine } from './snapshot-lines.ts'

function skippedEntryLines(entries: readonly SnapshotEntry[]): readonly string[] {
  return entries
    .filter(({ skipReason }) => skipReason !== null)
    .map(({ position, skipReason }) => `    position ${position}: ${skipReason}`)
}

function playlistEntries(snapshotPlaylist: SnapshotPlaylist): readonly PlaylistEntry[] {
  return snapshotPlaylist.kind === 'to-copy' ? snapshotPlaylist.entries : []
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
    ...CATEGORY_NAMES.flatMap((name) => [
      `- ${categoryLine(name, categories[name])}`,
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
