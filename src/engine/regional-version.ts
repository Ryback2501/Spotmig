import type { PlaylistItem } from './snapshot-storage.ts'

export function isRegionalVersion(expectedItem: PlaylistItem, foundItem: PlaylistItem): boolean {
  throw new Error(`not implemented: ${expectedItem.name} and ${foundItem.name}`)
}
