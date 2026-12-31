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
  it('asks Spotify who signed in, and keeps the ids with the tokens', async () => {
    const tokenStorage = new MemoryTokenStorage('DESTINATION', FIRST_TOKENS)
    const { accountClient, reader } = readerOver(tokenStorage)

    expect(await reader.accountIds()).toEqual(DESTINATION_IDS)

    expect(accountClient.requests).toEqual([{ method: 'GET', path: '/me' }])
    expect(await tokenStorage.tokens()).toEqual({ ...FIRST_TOKENS, accountIds: DESTINATION_IDS })
  })

  it('gives the ids kept with the tokens, without a request', async () => {
    const tokenStorage = new MemoryTokenStorage('DESTINATION', FIRST_TOKENS)
    await readerOver(tokenStorage).reader.accountIds()
    const { accountClient, reader } = readerOver(tokenStorage)

    expect(await reader.accountIds()).toEqual(DESTINATION_IDS)

    expect(accountClient.requests).toEqual([])
  })

  it('asks again after a new sign-in', async () => {
    const tokenStorage = new MemoryTokenStorage('DESTINATION', FIRST_TOKENS)
    await readerOver(tokenStorage).reader.accountIds()
    await tokenStorage.saveTokens({ ...FIRST_TOKENS, accessToken: 'access-of-other' })
    const { accountClient, reader } = readerOver(tokenStorage, OTHER_IDS)

    expect(await reader.accountIds()).toEqual(OTHER_IDS)

    expect(accountClient.requests).toHaveLength(1)
  })
})
