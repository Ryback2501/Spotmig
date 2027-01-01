import { expect, it } from 'vitest'

import { SessionTokenStorage } from '../src/storage/session-token-storage.ts'
import { MemoryWebStorage } from './memory-web-storage.ts'
import { FIRST_TOKENS } from './signed-in-parts.ts'

it('keeps the tokens of each account apart, also for the next page of the tab', async () => {
  const webStorage = new MemoryWebStorage()
  const secondTokens = { ...FIRST_TOKENS, accessToken: 'access-of-destination' }
  await new SessionTokenStorage('SOURCE', webStorage).saveTokens(FIRST_TOKENS)
  await new SessionTokenStorage('DESTINATION', webStorage).saveTokens(secondTokens)

  const sourceStorage = new SessionTokenStorage('SOURCE', webStorage)
  const destinationStorage = new SessionTokenStorage('DESTINATION', webStorage)

  expect(sourceStorage.role).toBe('SOURCE')
  expect(await sourceStorage.tokens()).toEqual(FIRST_TOKENS)
  expect(await destinationStorage.tokens()).toEqual(secondTokens)
})

it('forgets only the tokens of its own account', async () => {
  const webStorage = new MemoryWebStorage()
  const sourceStorage = new SessionTokenStorage('SOURCE', webStorage)
  const destinationStorage = new SessionTokenStorage('DESTINATION', webStorage)
  await sourceStorage.saveTokens(FIRST_TOKENS)
  await destinationStorage.saveTokens(FIRST_TOKENS)

  await destinationStorage.deleteTokens()

  expect(await destinationStorage.tokens()).toBeNull()
  expect(await sourceStorage.tokens()).toEqual(FIRST_TOKENS)
})

it('has no tokens at first, and keeps them under a name of this app', async () => {
  const webStorage = new MemoryWebStorage()
  const sourceStorage = new SessionTokenStorage('SOURCE', webStorage)
  expect(await sourceStorage.tokens()).toBeNull()

  await sourceStorage.saveTokens(FIRST_TOKENS)

  expect(webStorage.length).toBe(1)
  expect(webStorage.key(0)).toMatch(/^spotmig:/)
})
