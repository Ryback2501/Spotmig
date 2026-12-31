import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { PlaylistEntry } from '../../src/engine/snapshot-storage.ts'

function skippedEntries(entries: readonly PlaylistEntry[]): readonly PlaylistEntry[] {
  return entries.filter((entry) => entry.skipReason !== null)
}

function playlistLine(snapshotPlaylist: SnapshotPlaylist): string {
  const { name } = snapshotPlaylist.playlist
  switch (snapshotPlaylist.kind) {
    case 'to-follow':
      return `${name}: to follow`
    case 'skipped':
      return `${name}: skipped (${snapshotPlaylist.reason})`
    case 'to-copy': {
      const entryCount = snapshotPlaylist.entries.length
      const skippedCount = skippedEntries(snapshotPlaylist.entries).length
      return `${name}: ${entryCount} entries, ${entryCount - skippedCount} migratable, ${skippedCount} skipped`
    }
  }
}

function skippedEntryLines(snapshotPlaylist: SnapshotPlaylist): readonly string[] {
  if (snapshotPlaylist.kind !== 'to-copy') {
    return []
  }
  return skippedEntries(snapshotPlaylist.entries).map(
    ({ position, skipReason }) => `    position ${position}: ${skipReason}`,
  )
}

function entryLine({ position, item, skipReason }: PlaylistEntry): string {
  const description =
    item === null
      ? '(unavailable item)'
      : `${item.type.padEnd(7)}  ${item.name} - ${item.artists.join(', ') || '-'}`
  const skipMark = skipReason === null ? '' : ` [${skipReason}]`
  return `${String(position).padStart(3)}  ${description}${skipMark}`
}

export function summaryLines(playlists: readonly SnapshotPlaylist[]): readonly string[] {
  const followedCount = playlists.filter(({ kind }) => kind === 'to-follow').length
  const ownedCount = playlists.length - followedCount
  return [
    `SOURCE playlists: ${ownedCount} owned, ${followedCount} followed`,
    ...playlists.flatMap((playlist) => [
      `- ${playlistLine(playlist)}`,
      ...skippedEntryLines(playlist),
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
  const entries = shownPlaylist.kind === 'to-copy' ? shownPlaylist.entries : []
  return [playlistLine(shownPlaylist), ...entries.map(entryLine)]
}
