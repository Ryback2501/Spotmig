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
const COVER_COLOURS = ['#2a5d9f', '#7a3fa0', '#b0413e', '#b36b1e', '#4b5fc4', '#8a4b6b']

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

function coverAddress(number: number, width: number): string {
  const colour = elementAt(COVER_COLOURS, number)
  const radius = 1 + (number % 3)
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}" viewBox="0 0 8 8"><path fill="${colour}" d="M0 0h8v8H0z"/><circle cx="4" cy="4" r="${radius}" fill="#fff" fill-opacity=".4"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(drawing)}`
}

export function demoImages(number: number): readonly FakeImage[] {
  return IMAGE_WIDTHS.map((width) => ({ url: coverAddress(number, width), width }))
}

export function demoTrack(number: number): FakeTrack {
  return {
    type: 'track',
    uri: `spotify:track:demo${number}`,
    name: demoTitle(number),
    artists: [{ name: demoArtistName(number) }],
    album: { images: demoImages(number) },
  }
}
