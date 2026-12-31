import type { FakePlaylist } from '../../src/fake/fake-account.ts'

export interface DestinationContent {
  readonly playlists: readonly FakePlaylist[]
  readonly libraryUris: readonly string[]
}

export function destinationDifference(
  expectedContent: DestinationContent,
  foundContent: DestinationContent,
): string | null {
  return `not implemented: ${expectedContent.playlists.length}, ${foundContent.playlists.length}`
}
