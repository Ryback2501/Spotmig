import { describe, expect, it } from 'vitest'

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

  it('refuses the same account twice, and forgets its tokens', async () => {
    const { accountConnections, tokenStorageByRole } = demoParts({ problem: 'same-account' })
    await accountConnections.connect('SOURCE')

    expect(await accountConnections.connect('DESTINATION')).toEqual({ status: 'same-account' })

    expect(await tokenStorageByRole.DESTINATION.tokens()).toBeNull()
    expect(await tokenStorageByRole.SOURCE.tokens()).not.toBeNull()
    expect(await accountConnections.connect('DESTINATION')).toEqual({ status: 'same-account' })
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
