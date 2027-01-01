import type { DemoProblem } from './demo-problems.ts'
import { entriesWithRegionalTracks } from './entry-changes.ts'
import type { FakeAccount, FakePlaylist } from './fake-account.ts'
import type { FakeSpotify } from './fake-spotify.ts'

const REGIONAL_TRACK_COUNT = 3
const REFUSED_POSITION = 57
const UNAVAILABLE_EPISODE_COUNT = 2

interface ProblemTargets {
  readonly source: FakeAccount
  readonly changingPlaylistName: string
}

function longestPlaylist({ playlists }: FakeAccount): FakePlaylist {
  return playlists.reduce((longest, playlist) =>
    playlist.entries.length > longest.entries.length ? playlist : longest,
  )
}

function refuseOneEntry(fakeSpotify: FakeSpotify, { name, entries }: FakePlaylist): void {
  const refusedItem = entries[REFUSED_POSITION]?.item ?? null
  if (refusedItem === null) {
    throw new Error(`"${name}" has no item that can be refused at position ${REFUSED_POSITION}`)
  }
  fakeSpotify.refuseAddition(name, refusedItem.uri)
}

export function causeLibraryProblem(
  fakeSpotify: FakeSpotify,
  demoProblem: DemoProblem | null,
  { source, changingPlaylistName }: ProblemTargets,
): void {
  const causes: Readonly<Partial<Record<DemoProblem, () => void>>> = {
    changing: () => {
      fakeSpotify.changeDuringReads(changingPlaylistName, Infinity)
    },
    unavailable: () => {
      fakeSpotify.refuseReads('/me/shows', 403)
    },
    regional: () => {
      fakeSpotify.changeBeforeReadBack(longestPlaylist(source).name, (entries) =>
        entriesWithRegionalTracks(entries, REGIONAL_TRACK_COUNT),
      )
    },
    'refused-item': () => {
      refuseOneEntry(fakeSpotify, longestPlaylist(source))
    },
    'not-available': () => {
      const episodes = source.library.episodes.slice(0, UNAVAILABLE_EPISODE_COUNT)
      fakeSpotify.leaveUnsaved(episodes.map(({ episode }) => episode.uri))
    },
  }
  if (demoProblem !== null) {
    causes[demoProblem]?.()
  }
}
