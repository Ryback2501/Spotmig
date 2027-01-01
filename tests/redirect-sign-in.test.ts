import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import type { FormRequest } from '../src/spotify/form-client.ts'
import type { HttpResponse } from '../src/spotify/http-client.ts'
import { codeChallenge } from '../src/spotify/pkce.ts'
import { RedirectSignIn } from '../src/spotify/redirect-sign-in.ts'
import type { SignInAttempt } from '../src/spotify/sign-in-attempt.ts'
import type { Role } from '../src/spotify/spotify-request.ts'
import { SessionValueStorage } from '../src/storage/session-value-storage.ts'
import { MemoryWebStorage } from './memory-web-storage.ts'

const SPOTIFY_APP = { clientId: 'my-client-id', redirectUri: 'http://127.0.0.1:5173/' }
const TOKENS: HttpResponse = {
  status: 200,
  body: { access_token: 'access-1', expires_in: 3600, refresh_token: 'refresh-1' },
}
const SOURCE_SCOPES =
  'playlist-read-private playlist-read-collaborative user-library-read user-follow-read'
const DESTINATION_SCOPES =
  'playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private user-library-read user-library-modify user-follow-read user-follow-modify'

function signInParts(response = TOKENS) {
  const clock = new SimulatedClock()
  const attemptStorage = new SessionValueStorage<SignInAttempt>('sign-in', new MemoryWebStorage())
  const openedAddresses: URL[] = []
  const formRequests: FormRequest[] = []
  const redirectSignIn = new RedirectSignIn(SPOTIFY_APP, attemptStorage, {
    formClient: {
      post: (request) => {
        formRequests.push(request)
        return Promise.resolve(response)
      },
    },
    clock,
    openAddress: (address) => {
      openedAddresses.push(new URL(address))
    },
  })
  const startedAttempt = async (role: Role): Promise<SignInAttempt> => {
    await redirectSignIn.start(role)
    return attemptStorage.value() ?? expect.fail('no sign-in was started')
  }
  return { clock, attemptStorage, openedAddresses, formRequests, redirectSignIn, startedAttempt }
}

describe('RedirectSignIn', () => {
  it.each([
    ['SOURCE', SOURCE_SCOPES],
    ['DESTINATION', DESTINATION_SCOPES],
  ] as const)('opens the page of Spotify for %s, with its permissions', async (role, scopes) => {
    const { openedAddresses, startedAttempt } = signInParts()

    const { state, codeVerifier } = await startedAttempt(role)

    expect(openedAddresses.map(({ origin, pathname }) => origin + pathname)).toEqual([
      'https://accounts.spotify.com/authorize',
    ])
    expect(Object.fromEntries(openedAddresses[0]?.searchParams ?? [])).toEqual({
      response_type: 'code',
      client_id: 'my-client-id',
      redirect_uri: 'http://127.0.0.1:5173/',
      scope: scopes,
      state,
      code_challenge_method: 'S256',
      code_challenge: await codeChallenge(codeVerifier),
      show_dialog: 'true',
    })
    expect(state).toMatch(new RegExp(`^${role}\\.[A-Za-z0-9_-]{43}$`))
  })

  it('uses a new state and a new verifier each time', async () => {
    const { startedAttempt } = signInParts()

    const first = await startedAttempt('SOURCE')
    const second = await startedAttempt('SOURCE')

    expect(second.state).not.toBe(first.state)
    expect(second.codeVerifier).not.toBe(first.codeVerifier)
  })

  it('exchanges the code for the tokens of the role that signed in', async () => {
    const { clock, attemptStorage, formRequests, redirectSignIn, startedAttempt } = signInParts()
    const { state, codeVerifier } = await startedAttempt('DESTINATION')
    await clock.sleep(5000)

    expect(await redirectSignIn.finish({ code: 'abc', state })).toEqual({
      role: 'DESTINATION',
      tokens: { accessToken: 'access-1', expiresAt: 3_605_000, refreshToken: 'refresh-1' },
    })

    expect(formRequests).toEqual([
      {
        url: 'https://accounts.spotify.com/api/token',
        form: {
          grant_type: 'authorization_code',
          code: 'abc',
          redirect_uri: 'http://127.0.0.1:5173/',
          client_id: 'my-client-id',
          code_verifier: codeVerifier,
        },
      },
    ])
    expect(attemptStorage.value()).toBeNull()
  })

  it('refuses a state that it did not send, without a request', async () => {
    const { attemptStorage, formRequests, redirectSignIn, startedAttempt } = signInParts()
    const attempt = await startedAttempt('SOURCE')

    await expect(redirectSignIn.finish({ code: 'abc', state: 'SOURCE.other' })).rejects.toThrow(
      'this sign-in was not started in this tab',
    )

    expect(formRequests).toEqual([])
    expect(attemptStorage.value()).toEqual(attempt)
  })

  it('refuses a return when no sign-in was started, without a request', async () => {
    const { formRequests, redirectSignIn } = signInParts()

    await expect(redirectSignIn.finish({ code: 'abc', state: '' })).rejects.toThrow(
      'this sign-in was not started in this tab',
    )

    expect(formRequests).toEqual([])
  })

  it('accepts each return only once, also when Spotify refuses the code', async () => {
    const refusal = { status: 400, body: { error: 'invalid_grant' } }
    const { formRequests, redirectSignIn, startedAttempt } = signInParts(refusal)
    const { state } = await startedAttempt('SOURCE')

    await expect(redirectSignIn.finish({ code: 'used', state })).rejects.toThrow(
      'exchanging the code of the SOURCE account failed with status 400',
    )
    await expect(redirectSignIn.finish({ code: 'used', state })).rejects.toThrow(
      'this sign-in was not started in this tab',
    )

    expect(formRequests).toHaveLength(1)
  })

  it.each([
    [400, { error: 'invalid_grant' }, 'code-refused'],
    [400, { error: 'invalid_client' }, 'spotify-problem'],
    [503, null, 'spotify-problem'],
  ])('explains a code answered with status %i and %j', async (status, body, failure) => {
    const { redirectSignIn, startedAttempt } = signInParts({ status, body })
    const { state } = await startedAttempt('SOURCE')

    await expect(redirectSignIn.finish({ code: 'abc', state })).rejects.toMatchObject({ failure })
  })

  it('explains a return that was not started in this tab', async () => {
    const { redirectSignIn } = signInParts()

    await expect(redirectSignIn.finish({ code: 'x', state: 'y' })).rejects.toMatchObject({
      failure: 'not-started-here',
    })
  })
})
