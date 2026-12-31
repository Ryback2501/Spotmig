import type { FakeImage, FakeTrack } from './fake-account.ts'

const NAME_STARTS = [
  'Midnight',
  'Golden',
  'Silent',
  'Electric',
  'Paper',
  'Velvet',
  'Broken',
  'Distant',
  'Crimson',
  'Hollow',
  'Restless',
  'Silver',
  'Burning',
  'Frozen',
  'Wild',
  'Faded',
]
const NAME_ENDS = [
  'Highway',
  'River',
  'Mirror',
  'Summer',
  'Letters',
  'Harbour',
  'Skyline',
  'Garden',
  'Thunder',
  'Lullaby',
  'Compass',
  'Shadows',
  'Carnival',
  'Horizon',
  'Embers',
  'Tide',
]
const ARTIST_NAMES = [
  'The Lanterns',
  'Marla Voss',
  'Northbound',
  'Los Faroles',
  'Ada & the Tides',
  'Kite Season',
  'Copper Fox',
]

const IMAGE_WIDTHS = [640, 300, 64]

function elementAt(values: readonly string[], index: number): string {
  const element = values[index % values.length]
  if (element === undefined) {
    throw new Error('the demo library needs at least one name')
  }
  return element
}

export function demoTitle(number: number): string {
  const nameEnd = elementAt(NAME_ENDS, number + Math.floor(number / NAME_STARTS.length))
  return `${elementAt(NAME_STARTS, number)} ${nameEnd}`
}

export function demoArtistName(number: number): string {
  return elementAt(ARTIST_NAMES, number)
}

export function demoImages(name: string): readonly FakeImage[] {
  return IMAGE_WIDTHS.map((width) => ({ url: `https://covers.example/${name}-${width}`, width }))
}

export function demoTrack(number: number): FakeTrack {
  return {
    type: 'track',
    uri: `spotify:track:demo${number}`,
    name: demoTitle(number),
    artists: [{ name: demoArtistName(number) }],
    album: { images: demoImages(`track-${number}`) },
  }
}
