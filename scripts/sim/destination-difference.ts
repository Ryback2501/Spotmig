import type { FakePlaylist } from '../../src/fake/fake-account.ts'

export interface DestinationContent {
  readonly playlists: readonly FakePlaylist[]
  readonly libraryUris: readonly string[]
}

function playlistLines(playlist: FakePlaylist): readonly string[] {
  const { name, description, public: isPublic, collaborative, entries } = playlist
  const details = JSON.stringify({ description, public: isPublic, collaborative })
  return [
    `playlist "${name}" ${details}`,
    ...entries.map(({ item }) => item?.uri ?? 'an unavailable entry'),
    `the end of "${name}"`,
  ]
}

function contentLines({ playlists, libraryUris }: DestinationContent): readonly string[] {
  return [...playlists.flatMap(playlistLines), ...libraryUris]
}

export function destinationDifference(
  expectedContent: DestinationContent,
  foundContent: DestinationContent,
): string | null {
  const expectedLines = contentLines(expectedContent)
  const foundLines = contentLines(foundContent)
  const lineCount = Math.max(expectedLines.length, foundLines.length)
  for (let index = 0; index < lineCount; index += 1) {
    if (expectedLines[index] !== foundLines[index]) {
      return `expected ${expectedLines[index] ?? 'nothing'}, found ${foundLines[index] ?? 'nothing'}`
    }
  }
  return null
}
