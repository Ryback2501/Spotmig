import type { FakeEntry, FakeTrack } from './fake-account.ts'

export type EntriesChange = (entries: readonly FakeEntry[]) => readonly FakeEntry[]

function trackEntryNamed(name: string, trackId: string): FakeEntry {
  const uri = `spotify:track:${trackId}`
  const artists = [{ name: 'Someone Else' }]
  return { is_local: false, item: { type: 'track', uri, name, artists, album: { images: [] } } }
}

const REPLACEMENT_ENTRY = trackEntryNamed('Replaced by Hand', 'replacement')
const ADDED_ENTRY = trackEntryNamed('Added by Hand', 'addition')

function regionalText(text: string | null): string | null {
  return text === null ? null : text.toUpperCase().replaceAll(' ', '  ')
}

function regionalTrack(track: FakeTrack): FakeTrack {
  return {
    ...track,
    uri: `${track.uri}-regional`,
    name: regionalText(track.name),
    artists: track.artists.map(({ name }) => ({ name: regionalText(name) })),
  }
}

export function entriesWithRegionalTracks(
  entries: readonly FakeEntry[],
  trackCount: number,
): readonly FakeEntry[] {
  const trackIndexes = entries.flatMap(({ item }, index) => (item?.type === 'track' ? [index] : []))
  const changedIndexes = new Set(trackIndexes.slice(0, trackCount))
  return entries.map((entry, index) =>
    entry.item?.type === 'track' && changedIndexes.has(index)
      ? { ...entry, item: regionalTrack(entry.item) }
      : entry,
  )
}

export function entriesWithReplacement(
  entries: readonly FakeEntry[],
  replacedIndex: number,
): readonly FakeEntry[] {
  return entries.with(replacedIndex, REPLACEMENT_ENTRY)
}

export function entriesWithAddition(entries: readonly FakeEntry[]): readonly FakeEntry[] {
  return [...entries, ADDED_ENTRY]
}
