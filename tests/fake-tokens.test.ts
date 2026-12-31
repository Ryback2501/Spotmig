import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { FakeTokenEndpoint } from '../src/fake/fake-token-endpoint.ts'
import { FakeTokens } from '../src/fake/fake-tokens.ts'
import { TokenCheckingHttpClient } from '../src/fake/token-checking-http-client.ts'
import type { HttpResponse } from '../src/spotify/http-client.ts'
import { textField } from '../src/spotify/json-fields.ts'
import { sourceWith } from './small-source.ts'

const TOKEN_URL = 'https://accounts.spotify.com/api/token'

function signedInSource(refreshTokenUse: 'kept' | 'rotated' = 'kept') {
  const clock = new SimulatedClock()
  const fakeTokens = new FakeTokens(clock, refreshTokenUse)
  const source = sourceWith()
  const tokens = fakeTokens.signIn('SOURCE', source.accessToken)
  const httpClient = new TokenCheckingHttpClient(new FakeSpotify(source), fakeTokens)
  const endpoint = new FakeTokenEndpoint(fakeTokens)
  const readAccount = (accessToken: string): Promise<HttpResponse> =>
    httpClient.send({ method: 'GET', url: 'https://api.spotify.com/v1/me', accessToken })
  const refresh = (refreshToken: string): Promise<HttpResponse> =>
    endpoint.post({
      url: TOKEN_URL,
      form: { grant_type: 'refresh_token', refresh_token: refreshToken, client_id: 'client' },
    })
  return { clock, fakeTokens, tokens, endpoint, readAccount, refresh }
}

describe('the access tokens of the fake Spotify', () => {
  it('are accepted for 3600 seconds, and get a 401 from then on', async () => {
    const { clock, tokens, readAccount } = signedInSource()

    expect(tokens.expiresAt).toBe(3_600_000)
    await clock.sleep(3_599_999)
    expect(await readAccount(tokens.accessToken)).toMatchObject({ status: 200 })
    await clock.sleep(1)
    expect(await readAccount(tokens.accessToken)).toMatchObject({ status: 401 })
  })

  it('are replaced by a refresh, for the same account', async () => {
    const { clock, tokens, readAccount, refresh } = signedInSource()
    await clock.sleep(1_000_000)

    const { status, body } = await refresh(tokens.refreshToken)

    const newAccessToken = textField(body, 'access_token')
    expect(status).toBe(200)
    expect(body).toEqual({ access_token: newAccessToken, token_type: 'Bearer', expires_in: 3600 })
    expect(await readAccount(tokens.accessToken)).toMatchObject({ status: 401 })
    await clock.sleep(3_599_999)
    expect(await readAccount(newAccessToken)).toMatchObject({
      status: 200,
      body: { account_id: 'source-account' },
    })
  })

  it('differ for two sign-ins with the same account, and expire apart', () => {
    const fakeTokens = new FakeTokens(new SimulatedClock(), 'kept')
    const source = fakeTokens.signIn('SOURCE', 'same-account')
    const destination = fakeTokens.signIn('DESTINATION', 'same-account')

    fakeTokens.refuseAccessToken(destination.accessToken)

    expect(fakeTokens.accountRole(source.accessToken)).toBe('SOURCE')
    expect(fakeTokens.accountRole(destination.accessToken)).toBe('DESTINATION')
    expect(fakeTokens.accountToken(source.accessToken)).toBe('same-account')
    expect(fakeTokens.accountToken(destination.accessToken)).toBeNull()
  })

  it('stop working when somebody else signs in for the same role', () => {
    const fakeTokens = new FakeTokens(new SimulatedClock(), 'kept')
    const earlierTokens = fakeTokens.signIn('DESTINATION', 'first-account')
    const laterTokens = fakeTokens.signIn('DESTINATION', 'second-account')

    expect(fakeTokens.accountToken(earlierTokens.accessToken)).toBeNull()
    expect(fakeTokens.accountToken(laterTokens.accessToken)).toBe('second-account')
  })

  it('get a 401 when nobody received them', async () => {
    const { readAccount } = signedInSource()

    expect(await readAccount('invented')).toMatchObject({ status: 401 })
  })

  it('get a 401 after they are refused, and can be refreshed', async () => {
    const { fakeTokens, tokens, readAccount, refresh } = signedInSource()

    fakeTokens.refuseAccessToken(tokens.accessToken)

    expect(await readAccount(tokens.accessToken)).toMatchObject({ status: 401 })
    expect(await refresh(tokens.refreshToken)).toMatchObject({ status: 200 })
  })
})

describe('the refresh tokens of the fake Spotify', () => {
  it('can be used again when they are kept', async () => {
    const { tokens, refresh } = signedInSource('kept')

    await refresh(tokens.refreshToken)

    expect(await refresh(tokens.refreshToken)).toMatchObject({ status: 200 })
  })

  it('work once when they are rotated', async () => {
    const { tokens, refresh } = signedInSource('rotated')

    const { body } = await refresh(tokens.refreshToken)

    const newRefreshToken = textField(body, 'refresh_token')
    expect(await refresh(tokens.refreshToken)).toMatchObject({
      status: 400,
      body: { error: 'invalid_grant' },
    })
    expect(await refresh(newRefreshToken)).toMatchObject({ status: 200 })
  })

  it('stop working when all tokens of the account are refused', async () => {
    const { fakeTokens, tokens, readAccount, refresh } = signedInSource()

    fakeTokens.refuseAllTokens('SOURCE')

    expect(await readAccount(tokens.accessToken)).toMatchObject({ status: 401 })
    expect(await refresh(tokens.refreshToken)).toMatchObject({
      status: 400,
      body: { error: 'invalid_grant' },
    })
  })

  it('start with fake-token-, as every new token does', async () => {
    const { tokens, refresh } = signedInSource('rotated')

    const { body } = await refresh(tokens.refreshToken)

    expect(tokens.refreshToken).toMatch(/^fake-token-/)
    expect(textField(body, 'refresh_token')).toMatch(/^fake-token-/)
    expect(textField(body, 'access_token')).toMatch(/^fake-token-/)
  })
})

describe('the token endpoint of the fake Spotify', () => {
  it.each([
    ['no client id', { client_id: '' }, 'invalid_client'],
    ['a client secret', { client_secret: 'secret' }, 'invalid_client'],
    ['another grant type', { grant_type: 'client_credentials' }, 'unsupported_grant_type'],
  ])('refuses a refresh with %s', async (_name, changes, error) => {
    const { tokens, endpoint } = signedInSource()
    const form = {
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
      client_id: 'client',
      ...changes,
    }

    expect(await endpoint.post({ url: TOKEN_URL, form })).toEqual({ status: 400, body: { error } })
  })

  it('answers only at its own address', async () => {
    const { endpoint } = signedInSource()

    expect(await endpoint.post({ url: 'https://api.spotify.com/v1/token', form: {} })).toEqual({
      status: 404,
      body: { error: 'not_found' },
    })
  })
})
