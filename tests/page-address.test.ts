import { expect, it } from 'vitest'

import { loopbackPageAddress, redirectUri } from '../src/page-address.ts'

it.each([
  ['http://127.0.0.1:5173/', 'http://127.0.0.1:5173/'],
  ['http://127.0.0.1:5173/index.html?x=1', 'http://127.0.0.1:5173/'],
  ['https://someone.github.io/Spotmig/', 'https://someone.github.io/Spotmig/'],
  ['https://someone.github.io/Spotmig/index.html?a=/b/#c/d', 'https://someone.github.io/Spotmig/'],
])('the Redirect URI of %s is the folder of the app', (pageAddress, expectedUri) => {
  expect(redirectUri(pageAddress)).toBe(expectedUri)
})

it('has the same page on 127.0.0.1 for an address on localhost', () => {
  expect(loopbackPageAddress('http://localhost:5173/index.html?x=1#y')).toBe(
    'http://127.0.0.1:5173/index.html?x=1#y',
  )
})

it.each(['http://127.0.0.1:5173/', 'https://someone.github.io/Spotmig/?from=localhost'])(
  'has no other address for %s, which Spotify accepts',
  (pageAddress) => {
    expect(loopbackPageAddress(pageAddress)).toBeNull()
  },
)
