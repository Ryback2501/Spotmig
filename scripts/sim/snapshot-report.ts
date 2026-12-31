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
      const total = snapshotPlaylist.entries.length
      const skipped = skippedEntries(snapshotPlaylist.entries).length
      return `${name}: ${total} entries, ${total - skipped} migratable, ${skipped} skipped`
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
  const followed = playlists.filter(({ kind }) => kind === 'to-follow').length
  const owned = playlists.length - followed
  return [
    `SOURCE playlists: ${owned} owned, ${followed} followed`,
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
  const shown = playlists.find(({ playlist }) => playlist.name === playlistName)
  if (shown === undefined) {
    throw new Error(`the snapshot has no playlist called "${playlistName}"`)
  }
  const entries = shown.kind === 'to-copy' ? shown.entries : []
  return [playlistLine(shown), ...entries.map(entryLine)]
}
