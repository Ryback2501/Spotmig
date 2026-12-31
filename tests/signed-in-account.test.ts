import { describe, expect, it } from 'vitest'

import { type HttpResponse, NetworkError } from '../src/spotify/http-client.ts'
import { SignInNeededError } from '../src/spotify/signed-in-account.ts'
import { TokenRefreshError } from '../src/spotify/token-refresh.ts'
import { FIRST_TOKENS, INVALID_GRANT, REFRESHED, signedInParts } from './signed-in-parts.ts'

const NETWORK_DOWN = new NetworkError('network down')
const RATE_LIMIT: HttpResponse = { status: 429, body: { error: { status: 429 } } }

function status(statusCode: number): HttpResponse {
  return { status: statusCode, body: {} }
}

describe('SignedInAccount before a request', () => {
  it('gives the stored token until it expires, without a refresh', async () => {
    const { clock, formClient, signedInAccount } = signedInParts([])
    await clock.sleep(3_599_999)

    expect(await signedInAccount.accessToken()).toBe('access-1')

    expect(formClient.requests).toEqual([])
  })

  it('refreshes the token at its expiry time, and keeps the refresh token', async () => {
    const { clock, tokenStorage, signedInAccount } = signedInParts([])
    await clock.sleep(3_600_000)

    expect(await signedInAccount.accessToken()).toBe('access-2')

    expect(await tokenStorage.tokens()).toEqual({
      accessToken: 'access-2',
      expiresAt: 7_200_000,
      refreshToken: 'refresh-1',
    })
  })

  it('keeps who signed in when it refreshes the token', async () => {
    const accountIds = { accountId: 'destination-account', userId: 'destination-user' }
    const { tokenStorage, signedInAccount } = signedInParts([], { ...FIRST_TOKENS, accountIds })

    await signedInAccount.accessTokenAfterRefusal('access-1')

    expect(await tokenStorage.tokens()).toMatchObject({ accessToken: 'access-2', accountIds })
  })

  it('sends the refresh token and the client id, and no client secret', async () => {
    const { clock, formClient, signedInAccount } = signedInParts([])
    await clock.sleep(3_600_000)

    await signedInAccount.accessToken()

    expect(formClient.requests).toEqual([
      {
        url: 'https://accounts.spotify.com/api/token',
        form: {
          grant_type: 'refresh_token',
          refresh_token: 'refresh-1',
          client_id: 'my-client-id',
        },
      },
    ])
  })

  it('asks to sign in when the account has no tokens, and sends nothing', async () => {
    const { formClient, signedInAccount } = signedInParts([], null)

    await expect(signedInAccount.accessToken()).rejects.toThrow(
      new SignInNeededError('DESTINATION'),
    )

    expect(formClient.requests).toEqual([])
  })
})

describe('SignedInAccount after a refused token', () => {
  it('refreshes a token that has not expired', async () => {
    const { formClient, signedInAccount } = signedInParts([])

    expect(await signedInAccount.accessTokenAfterRefusal('access-1')).toBe('access-2')

    expect(formClient.requests).toHaveLength(1)
  })

  it('gives the newer token when the refused one was already replaced', async () => {
    const { formClient, signedInAccount } = signedInParts([])
    await signedInAccount.accessTokenAfterRefusal('access-1')

    expect(await signedInAccount.accessTokenAfterRefusal('access-1')).toBe('access-2')

    expect(formClient.requests).toHaveLength(1)
  })

  it('replaces the refresh token at once when the response has a new one', async () => {
    const rotated = { status: 200, body: { access_token: 'access-2', expires_in: 60 } }
    const { formClient, tokenStorage, signedInAccount } = signedInParts([
      { ...rotated, body: { ...rotated.body, refresh_token: 'refresh-2' } },
    ])

    await signedInAccount.accessTokenAfterRefusal('access-1')

    expect(await tokenStorage.tokens()).toEqual({
      accessToken: 'access-2',
      expiresAt: 60_000,
      refreshToken: 'refresh-2',
    })
    await signedInAccount.accessTokenAfterRefusal('access-2')
    expect(formClient.requests.map(({ form }) => form['refresh_token'])).toEqual([
      'refresh-1',
      'refresh-2',
    ])
  })
})

describe('SignedInAccount with several requests at the same moment', () => {
  it('sends one refresh, and gives the same token to all', async () => {
    const { clock, formClient, signedInAccount } = signedInParts([])
    await clock.sleep(3_600_000)

    const accessTokens = await Promise.all([
      signedInAccount.accessToken(),
      signedInAccount.accessTokenAfterRefusal('access-1'),
      signedInAccount.accessToken(),
    ])

    expect(accessTokens).toEqual(['access-2', 'access-2', 'access-2'])
    expect(formClient.requests).toHaveLength(1)
  })

  it('refreshes the newest token when an older one is refused at the same moment', async () => {
    const thirdTokens = { status: 200, body: { access_token: 'access-3', expires_in: 3600 } }
    const { formClient, signedInAccount } = signedInParts([REFRESHED, thirdTokens])
    await signedInAccount.accessTokenAfterRefusal('access-1')

    const accessTokens = await Promise.all([
      signedInAccount.accessTokenAfterRefusal('access-1'),
      signedInAccount.accessTokenAfterRefusal('access-2'),
      signedInAccount.accessTokenAfterRefusal('access-2'),
      signedInAccount.accessTokenAfterRefusal('access-1'),
    ])

    expect(accessTokens).toEqual(['access-3', 'access-3', 'access-3', 'access-3'])
    expect(formClient.requests).toHaveLength(2)
  })

  it('can refresh again after a refresh that failed', async () => {
    const { formClient, signedInAccount } = signedInParts([status(400)])
    await expect(signedInAccount.accessTokenAfterRefusal('access-1')).rejects.toThrow('400')

    expect(await signedInAccount.accessTokenAfterRefusal('access-1')).toBe('access-2')

    expect(formClient.requests).toHaveLength(2)
  })
})

describe('SignedInAccount when the refresh is refused with invalid_grant', () => {
  it('deletes the tokens, and asks to sign in', async () => {
    const { formClient, tokenStorage, signedInAccount } = signedInParts([INVALID_GRANT])

    await expect(signedInAccount.accessTokenAfterRefusal('access-1')).rejects.toThrow(
      new SignInNeededError('DESTINATION'),
    )

    expect(await tokenStorage.tokens()).toBeNull()
    expect(formClient.requests).toHaveLength(1)
  })
})

describe('SignedInAccount when the refresh fails in another way', () => {
  it.each([
    ['a rate limit', RATE_LIMIT],
    ['a network error', NETWORK_DOWN],
    ['a 500', status(500)],
    ['a 503', status(503)],
  ])('sends the refresh again after %s, with the same waits as a read', async (_name, outcome) => {
    const { formClient, signedInAccount } = signedInParts([outcome, outcome, REFRESHED])

    expect(await signedInAccount.accessTokenAfterRefusal('access-1')).toBe('access-2')

    expect(formClient.sentAt).toEqual([0, 500, 1500])
  })

  it('waits exactly the Retry-After, and stores the end of the wait', async () => {
    const { jobStorage, formClient, signedInAccount } = signedInParts([
      { ...RATE_LIMIT, retryAfter: '7' },
    ])

    await signedInAccount.accessTokenAfterRefusal('access-1')

    expect(formClient.sentAt).toEqual([0, 7000])
    expect(await jobStorage.wait()).toEqual({ end: 7000, reason: 'rate-limit' })
  })

  it.each([
    ['a rate limit', RATE_LIMIT],
    ['a network error', NETWORK_DOWN],
    ['a 503', status(503)],
  ])('gives up after the 5th refresh with %s, and keeps the tokens', async (_name, outcome) => {
    const { formClient, tokenStorage, signedInAccount } = signedInParts(Array(6).fill(outcome))

    const accessToken = signedInAccount.accessTokenAfterRefusal('access-1')

    await expect(accessToken).rejects.toBeInstanceOf(TokenRefreshError)
    await expect(accessToken).rejects.toMatchObject({ outcome })
    expect(formClient.requests).toHaveLength(5)
    expect(await tokenStorage.tokens()).toEqual(FIRST_TOKENS)
  })

  it.each([
    ['an exhausted quota', { status: 429, body: { error: { reason: 'QUOTA_EXCEEDED' } } }],
    ['a 400 with another reason', { status: 400, body: { error: 'invalid_client' } }],
    ['a 403', status(403)],
  ])('gives up at once after %s, and keeps the tokens', async (_name, outcome) => {
    const { formClient, tokenStorage, signedInAccount } = signedInParts([outcome])

    const accessToken = signedInAccount.accessTokenAfterRefusal('access-1')

    await expect(accessToken).rejects.toBeInstanceOf(TokenRefreshError)
    await expect(accessToken).rejects.toMatchObject({ outcome })
    expect(formClient.requests).toHaveLength(1)
    expect(await tokenStorage.tokens()).toEqual(FIRST_TOKENS)
  })
})
