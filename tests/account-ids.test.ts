import { describe, expect, it } from 'vitest'

import { AccountIdsReader } from '../src/spotify/account-ids.ts'
import { MemoryTokenStorage } from '../src/storage/memory-token-storage.ts'
import { DESTINATION_IDS, OTHER_IDS, ScriptedAccountClient } from './account-parts.ts'
import { FIRST_TOKENS } from './signed-in-parts.ts'

function readerOver(tokenStorage: MemoryTokenStorage, accountIds = DESTINATION_IDS) {
  const accountClient = new ScriptedAccountClient(accountIds)
  return { accountClient, reader: new AccountIdsReader(accountClient, tokenStorage) }
}

describe('AccountIdsReader', () => {
  it('asks Spotify who signed in, and keeps the ids and the name with the tokens', async () => {
    const tokenStorage = new MemoryTokenStorage('DESTINATION', FIRST_TOKENS)
    const { accountClient, reader } = readerOver(tokenStorage)

    expect(await reader.accountIds()).toEqual(DESTINATION_IDS)

    expect(accountClient.requests).toEqual([{ method: 'GET', path: '/me' }])
    expect(await tokenStorage.tokens()).toEqual({
      ...FIRST_TOKENS,
      accountIds: DESTINATION_IDS,
      displayName: 'destination-user',
    })
  })

  it('gives the ids kept with the tokens, without a request', async () => {
    const tokenStorage = new MemoryTokenStorage('DESTINATION', FIRST_TOKENS)
    await readerOver(tokenStorage).reader.accountIds()
    const { accountClient, reader } = readerOver(tokenStorage)

    expect(await reader.accountIds()).toEqual(DESTINATION_IDS)

    expect(accountClient.requests).toEqual([])
  })

  it('keeps the tokens of a refresh that happens during the request', async () => {
    const tokenStorage = new MemoryTokenStorage('DESTINATION', FIRST_TOKENS)
    const refreshedTokens = { accessToken: 'access-2', expiresAt: 7200, refreshToken: 'refresh-2' }
    const refreshingClient = {
      send: async () => {
        await tokenStorage.saveTokens(refreshedTokens)
        return { account_id: 'destination-account', id: 'destination-user' }
      },
    }

    await new AccountIdsReader(refreshingClient, tokenStorage).accountIds()

    expect(await tokenStorage.tokens()).toEqual({
      ...refreshedTokens,
      accountIds: DESTINATION_IDS,
      displayName: 'destination-user',
    })
  })

  it('asks again after a new sign-in', async () => {
    const tokenStorage = new MemoryTokenStorage('DESTINATION', FIRST_TOKENS)
    await readerOver(tokenStorage).reader.accountIds()
    await tokenStorage.saveTokens({ ...FIRST_TOKENS, accessToken: 'access-of-other' })
    const { accountClient, reader } = readerOver(tokenStorage, OTHER_IDS)

    expect(await reader.accountIds()).toEqual(OTHER_IDS)

    expect(accountClient.requests).toHaveLength(1)
  })

  it.each([
    ['Demo Source', 'Demo Source'],
    [null, 'source'],
  ])('names an account with the display name %j as %s', async (display_name, displayName) => {
    const accountClient = {
      send: () => Promise.resolve({ account_id: 'source-account', id: 'source', display_name }),
    }
    const tokenStorage = new MemoryTokenStorage('SOURCE', FIRST_TOKENS)

    expect(await new AccountIdsReader(accountClient, tokenStorage).accountProfile()).toEqual({
      accountIds: { accountId: 'source-account', userId: 'source' },
      displayName,
    })
  })
})
