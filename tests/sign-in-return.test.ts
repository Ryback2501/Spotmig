import { expect, it } from 'vitest'

import {
  addressWithoutSignIn,
  refusedSignInError,
  signInReturn,
} from '../src/spotify/sign-in-return.ts'

const PAGE = 'http://127.0.0.1:5173/'

it.each([
  ['?code=abc&state=SOURCE.1', { status: 'accepted', code: 'abc', state: 'SOURCE.1' }],
  ['?code=abc', { status: 'accepted', code: 'abc', state: '' }],
  ['?error=access_denied&state=SOURCE.1', { status: 'refused', error: 'access_denied' }],
])('reads how Spotify came back in %s', (query, expectedReturn) => {
  expect(signInReturn(`${PAGE}${query}`)).toEqual(expectedReturn)
})

it.each([
  ['access_denied', 'permission-refused'],
  ['server_error', 'spotify-problem'],
  ['<b>anything</b>', 'spotify-problem'],
])('explains a return with the error %s', (error, expectedFailure) => {
  expect(refusedSignInError(error).failure).toBe(expectedFailure)
})

it.each(['', '?x=1', '?state=SOURCE.1', '#code=abc'])(
  'finds no sign-in in the address when it ends in "%s"',
  (ending) => {
    expect(signInReturn(`${PAGE}${ending}`)).toBeNull()
  },
)

it.each([
  ['?code=abc&state=SOURCE.1', ''],
  ['?error=access_denied&state=SOURCE.1', ''],
  ['?x=1&code=abc&state=SOURCE.1#y', '?x=1#y'],
])('takes what Spotify added out of %s', (ending, expectedEnding) => {
  expect(addressWithoutSignIn(`${PAGE}${ending}`)).toBe(`${PAGE}${expectedEnding}`)
})
