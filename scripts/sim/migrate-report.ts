import { entryPage } from '../../src/engine/playlist-responses.ts'
import { migratableCount } from '../../src/engine/snapshot-entries.ts'
import type { PlaylistVerification } from '../../src/engine/playlist-verification.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { FakePlaylist } from '../../src/fake/fake-account.ts'
import { entryLine, playlistLine } from './snapshot-lines.ts'

function processedLine(snapshotPlaylist: SnapshotPlaylist): string {
  if (snapshotPlaylist.kind !== 'to-copy') {
    return playlistLine(snapshotPlaylist)
  }
  const { playlist, entries } = snapshotPlaylist
  const copiedCount = migratableCount(entries)
  const skippedCount = entries.length - copiedCount
  return `${playlist.name}: ${copiedCount} entries copied, ${skippedCount} skipped`
}

export function verificationLines(
  playlistName: string,
  verification: PlaylistVerification,
): readonly string[] {
  throw new Error(`not implemented: ${verification.status} for "${playlistName}"`)
}

export function jobLines(
  playlists: readonly SnapshotPlaylist[],
  processedIds: readonly string[],
): readonly string[] {
  const playlistById = new Map(playlists.map((playlist) => [playlist.playlist.id, playlist]))
  const processedPlaylists = processedIds.flatMap((id) => playlistById.get(id) ?? [])
  return processedPlaylists.length === 0
    ? ['Nothing to migrate']
    : processedPlaylists.map(processedLine)
}

export function destinationLines(
  playlists: readonly FakePlaylist[],
  playlistName: string,
): readonly string[] {
  const namedPlaylists = playlists.filter(({ name }) => name === playlistName)
  if (namedPlaylists.length === 0) {
    throw new Error(`DESTINATION has no playlist called "${playlistName}"`)
  }
  return namedPlaylists.flatMap(({ name, entries }) => [
    `${name}: ${entries.length} entries`,
    ...entryPage({ items: entries, next: null }, 0).values.map(entryLine),
  ])
}
