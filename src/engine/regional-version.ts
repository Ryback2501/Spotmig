import type { PlaylistItem } from './snapshot-storage.ts'

function normalisedText(text: string): string {
  return text.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ')
}

export function isSameItem(expectedItem: PlaylistItem, foundItem: PlaylistItem | null): boolean {
  return (
    foundItem !== null &&
    (foundItem.uri === expectedItem.uri || isRegionalVersion(expectedItem, foundItem))
  )
}

export function isRegionalVersion(expectedItem: PlaylistItem, foundItem: PlaylistItem): boolean {
  return (
    foundItem.type === expectedItem.type &&
    foundItem.name !== null &&
    expectedItem.name !== null &&
    normalisedText(foundItem.name) === normalisedText(expectedItem.name) &&
    foundItem.artists.length === expectedItem.artists.length &&
    foundItem.artists.every(
      (artist, index) =>
        normalisedText(artist) === normalisedText(expectedItem.artists[index] ?? ''),
    )
  )
}
