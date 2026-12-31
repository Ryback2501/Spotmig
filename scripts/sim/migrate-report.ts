import { entryPage } from '../../src/engine/playlist-responses.ts'
import { migratableCount } from '../../src/engine/snapshot-entries.ts'
import type { FailedEntry, PlaylistVerification } from '../../src/engine/playlist-verification.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'
import type { FakePlaylist } from '../../src/fake/fake-account.ts'
import { entryLine, itemText, playlistLine } from './snapshot-lines.ts'

function processedLine(snapshotPlaylist: SnapshotPlaylist): string {
  if (snapshotPlaylist.kind !== 'to-copy') {
    return playlistLine(snapshotPlaylist)
  }
  const { playlist, entries } = snapshotPlaylist
  const copiedCount = migratableCount(entries)
  const skippedCount = entries.length - copiedCount
  return `${playlist.name}: ${copiedCount} entries copied, ${skippedCount} skipped`
}

function differenceLine({ position, reason, expectedItem, foundItem }: FailedEntry): string {
  return `    position ${position} ${reason}: expected ${itemText(expectedItem)}, found ${itemText(foundItem)}`
}

export function verificationLines(
  playlistName: string,
  verification: PlaylistVerification,
): readonly string[] {
  if (verification.status === 'edited-in-destination') {
    const { status, expectedCount, foundCount } = verification
    return [`${playlistName}: ${status} (expected ${expectedCount}, found ${foundCount})`]
  }
  const { matchCount, regionalCount, failedEntries } = verification
  const differenceCount = failedEntries.length
  if (regionalCount === 0 && differenceCount === 0) {
    return [`${playlistName}: ${matchCount} / ${matchCount} match`]
  }
  const differences = `${differenceCount} ${differenceCount === 1 ? 'difference' : 'differences'}`
  return [
    `${playlistName}: ${matchCount} match, ${regionalCount} same track (different regional version), ${differences}`,
    ...failedEntries.map(differenceLine),
  ]
}

function processedLines(
  snapshotPlaylist: SnapshotPlaylist,
  verification: PlaylistVerification | null,
): readonly string[] {
  const line = processedLine(snapshotPlaylist)
  return verification === null
    ? [line]
    : [line, ...verificationLines(snapshotPlaylist.playlist.name, verification)]
}

export function jobLines(
  playlists: readonly SnapshotPlaylist[],
  verificationByProcessedId: ReadonlyMap<string, PlaylistVerification | null>,
): readonly string[] {
  const playlistById = new Map(playlists.map((playlist) => [playlist.playlist.id, playlist]))
  const lines = [...verificationByProcessedId].flatMap(([id, verification]) => {
    const snapshotPlaylist = playlistById.get(id)
    return snapshotPlaylist === undefined ? [] : processedLines(snapshotPlaylist, verification)
  })
  return lines.length === 0 ? ['Nothing to migrate'] : lines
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
