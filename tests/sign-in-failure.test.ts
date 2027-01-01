import { expect, it } from 'vitest'

import { NetworkError } from '../src/spotify/http-client.ts'
import { SignInError, signInFailure } from '../src/spotify/sign-in-failure.ts'
import { SignInNeededError } from '../src/spotify/signed-in-account.ts'
import { SpotifyRequestError } from '../src/spotify/spotify-request.ts'
import { TokenRefreshError } from '../src/spotify/token-refresh.ts'

function refusedRequest(status: number, body: unknown = null): SpotifyRequestError {
  return new SpotifyRequestError('GET /me failed', 'SOURCE', { status, body })
}

it.each([
  ['an error of the sign-in itself', new SignInError('code-refused', 'used'), 'code-refused'],
  ['a 403', refusedRequest(403), 'account-not-allowed'],
  ['a 429', refusedRequest(429), 'spotify-problem'],
  [
    'a quota that is used up',
    refusedRequest(429, { error: { reason: 'QUOTA_EXCEEDED' } }),
    'quota-exhausted',
  ],
  ['a 503', refusedRequest(503), 'spotify-problem'],
  ['a lost connection', new NetworkError('offline'), 'no-connection'],
  [
    'a connection lost in a refresh',
    new TokenRefreshError('refreshing failed', new NetworkError('offline')),
    'no-connection',
  ],
  [
    'a refresh that Spotify refuses',
    new TokenRefreshError('refreshing failed', { status: 500, body: null }),
    'spotify-problem',
  ],
  ['tokens that Spotify takes back', new SignInNeededError('SOURCE'), 'spotify-problem'],
])('explains %s', (_name, error, expectedFailure) => {
  expect(signInFailure(error)).toBe(expectedFailure)
})

it('has no explanation for an error that is not about the sign-in', () => {
  expect(signInFailure(new Error('the disk is full'))).toBeNull()
})
