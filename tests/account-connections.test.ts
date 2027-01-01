import { describe, expect, it, vi } from 'vitest'

import { NetworkError } from '../src/spotify/http-client.ts'
import { demoParts } from './demo-parts.ts'

const DEMO_SOURCE = {
  accountIds: { accountId: 'demo-source-account', userId: 'source' },
  displayName: 'Demo Source',
}
const DEMO_DESTINATION = {
  accountIds: { accountId: 'demo-destination-account', userId: 'destination' },
  displayName: 'Demo Destination',
}

describe('AccountConnections', () => {
  it('connects both accounts, and says who they are', async () => {
    const { accountConnections, tokenStorageByRole } = demoParts()

    expect(await accountConnections.connect('SOURCE')).toEqual({
      status: 'connected',
      accountProfile: DEMO_SOURCE,
    })
    expect(await accountConnections.connect('DESTINATION')).toEqual({
      status: 'connected',
      accountProfile: DEMO_DESTINATION,
    })
    expect(await tokenStorageByRole.DESTINATION.tokens()).toMatchObject({
      accountIds: DEMO_DESTINATION.accountIds,
    })
  })

  it('refuses the same account twice, says which one it is, and forgets its tokens', async () => {
    const { accountConnections, tokenStorageByRole } = demoParts({ problem: 'same-account' })
    await accountConnections.connect('SOURCE')

    const refusal = { status: 'same-account', accountProfile: DEMO_SOURCE }
    expect(await accountConnections.connect('DESTINATION')).toEqual(refusal)

    expect(await tokenStorageByRole.DESTINATION.tokens()).toBeNull()
    expect(await tokenStorageByRole.SOURCE.tokens()).not.toBeNull()
    expect(await accountConnections.connect('DESTINATION')).toEqual(refusal)
  })

  it('remembers a connected account without asking Spotify again', async () => {
    const { accountConnections, demoSpotify } = demoParts()
    await accountConnections.connect('SOURCE')
    const send = vi.spyOn(demoSpotify.httpClient, 'send')

    expect(await accountConnections.restoreConnection('SOURCE')).toEqual({
      status: 'connected',
      accountProfile: DEMO_SOURCE,
    })

    expect(await accountConnections.restoreConnection('DESTINATION')).toBeNull()
    expect(send).not.toHaveBeenCalled()
  })

  it('asks who signed in when the tokens are new', async () => {
    const { accountConnections, demoSpotify, tokenStorageByRole } = demoParts()
    await accountConnections.connect('SOURCE')
    await tokenStorageByRole.DESTINATION.saveTokens(demoSpotify.signIn('DESTINATION'))

    expect(await accountConnections.restoreConnection('DESTINATION')).toEqual({
      status: 'connected',
      accountProfile: DEMO_DESTINATION,
    })
  })

  it('refuses new tokens of the account that is already connected', async () => {
    const { accountConnections, demoSpotify, tokenStorageByRole } = demoParts({
      problem: 'same-account',
    })
    await accountConnections.connect('SOURCE')
    await tokenStorageByRole.DESTINATION.saveTokens(demoSpotify.signIn('DESTINATION'))

    expect(await accountConnections.restoreConnection('DESTINATION')).toMatchObject({
      status: 'same-account',
    })

    expect(await accountConnections.restoreConnection('DESTINATION')).toBeNull()
  })

  it('forgets new tokens when Spotify does not say who signed in', async () => {
    const { accountConnections, demoSpotify, tokenStorageByRole } = demoParts()
    await accountConnections.connect('SOURCE')
    await tokenStorageByRole.DESTINATION.saveTokens(demoSpotify.signIn('DESTINATION'))
    vi.spyOn(demoSpotify.httpClient, 'send').mockResolvedValue({ status: 403, body: null })

    await expect(accountConnections.restoreConnection('DESTINATION')).rejects.toThrow(
      'GET /me failed with status 403',
    )

    expect(await accountConnections.restoreConnection('DESTINATION')).toBeNull()
    expect(await accountConnections.restoreConnection('SOURCE')).not.toBeNull()
  })

  it.each([429, 503])(
    'keeps new tokens when Spotify answers with the temporary status %i',
    async (status) => {
      const { accountConnections, demoSpotify, tokenStorageByRole } = demoParts()
      await tokenStorageByRole.SOURCE.saveTokens(demoSpotify.signIn('SOURCE'))
      const send = vi.spyOn(demoSpotify.httpClient, 'send')
      send.mockResolvedValue({ status, body: null })
      await expect(accountConnections.restoreConnection('SOURCE')).rejects.toThrow(
        `GET /me failed with status ${status}`,
      )
      send.mockRestore()

      expect(await accountConnections.restoreConnection('SOURCE')).toEqual({
        status: 'connected',
        accountProfile: DEMO_SOURCE,
      })
    },
  )

  it('keeps new tokens when the connection is lost', async () => {
    const { accountConnections, demoSpotify, tokenStorageByRole } = demoParts()
    await tokenStorageByRole.SOURCE.saveTokens(demoSpotify.signIn('SOURCE'))
    vi.spyOn(demoSpotify.httpClient, 'send').mockRejectedValue(new NetworkError('offline'))

    await expect(accountConnections.restoreConnection('SOURCE')).rejects.toThrow('offline')

    expect(await tokenStorageByRole.SOURCE.tokens()).not.toBeNull()
  })

  it('signs an account in again with new tokens, and leaves checking it to the job', async () => {
    const { accountConnections, tokenStorageByRole } = demoParts()
    await accountConnections.connect('DESTINATION')

    await accountConnections.signInAgain('DESTINATION')

    const tokens = await tokenStorageByRole.DESTINATION.tokens()
    expect(tokens?.accessToken).toBe('fake-token-access-destination-2')
    expect(tokens).not.toHaveProperty('accountIds')
    expect(await tokenStorageByRole.SOURCE.tokens()).toBeNull()
  })
})
