import type { Selection } from '../../src/engine/selection.ts'
import type { SnapshotPlaylist } from '../../src/engine/snapshot-playlists.ts'

export function selectionFrom(text: string, playlists: readonly SnapshotPlaylist[]): Selection {
  throw new Error(`not implemented: selection of ${typeof text} in ${typeof playlists}`)
}
