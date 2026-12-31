import type { FakePlaylist } from './fake-account.ts'

export function playlistVersion(playlistId: string, versionNumber: number): string {
  return `${playlistId}-version-${versionNumber}`
}

export function playlistBody(
  { entries, ...details }: FakePlaylist,
  versionNumber: number,
): unknown {
  return {
    ...details,
    snapshot_id: playlistVersion(details.id, versionNumber),
    items: { total: entries.length },
  }
}
