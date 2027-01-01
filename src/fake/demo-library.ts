import { demoArtistName, demoImages, demoTitle, demoTrack } from './demo-items.ts'
import type { FakeAlbum, FakeArtist, FakeAudiobook, FakeLibrary } from './fake-account.ts'

const UNAVAILABLE_LIKED_SONG = 30
const NEWEST_DATE = Date.UTC(2026, 5, 1, 12)
const DAY_MILLISECONDS = 86_400_000

export function numbersTo(count: number): readonly number[] {
  return Array.from({ length: count }, (_, number) => number)
}

export function addedAt(number: number): string {
  const date = new Date(NEWEST_DATE - number * DAY_MILLISECONDS)
  return date.toISOString().replace('.000Z', 'Z')
}

function demoAlbum(number: number): FakeAlbum {
  return {
    type: 'album',
    uri: `spotify:album:demo${number}`,
    name: demoTitle(number),
    artists: [{ name: demoArtistName(number) }],
    images: demoImages(`album-${number}`),
  }
}

function demoArtist(number: number): FakeArtist {
  return {
    type: 'artist',
    id: `demo-artist-${number}`,
    uri: `spotify:artist:demo${number}`,
    name: `The ${demoTitle(number)} Band`,
    images: demoImages(`artist-${number}`),
  }
}

function demoAudiobook(number: number): FakeAudiobook {
  return {
    type: 'audiobook',
    uri: `spotify:show:demobook${number}`,
    name: `${demoTitle(number)}, a Novel`,
    authors: [{ name: 'Iris Calloway' }],
    narrators: [{ name: 'Tomas Reed' }],
    images: demoImages(`audiobook-${number}`),
  }
}

export function demoLibrary(): FakeLibrary {
  return {
    tracks: numbersTo(120).map((number) => ({
      added_at: addedAt(number),
      track: number === UNAVAILABLE_LIKED_SONG ? null : demoTrack(number),
    })),
    albums: numbersTo(30).map((number) => ({
      added_at: addedAt(number),
      album: demoAlbum(number),
    })),
    artists: numbersTo(60).map(demoArtist),
    shows: numbersTo(5).map((number) => ({
      added_at: addedAt(number),
      show: {
        type: 'show',
        uri: `spotify:show:demo${number}`,
        name: `${demoTitle(number)} Radio Hour`,
        publisher: 'Demo Radio',
        images: demoImages(`show-${number}`),
      },
    })),
    episodes: numbersTo(10).map((number) => ({
      added_at: addedAt(number),
      episode: {
        type: 'episode',
        uri: `spotify:episode:demo${number + 2}`,
        name: `Episode ${number + 1}: ${demoTitle(number)}`,
        images: demoImages(`episode-${number}`),
      },
    })),
    audiobooks: numbersTo(4).map(demoAudiobook),
  }
}
