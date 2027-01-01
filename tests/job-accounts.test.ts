import { describe, expect, it } from 'vitest'

import type { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { DESTINATION_IDS, OTHER_IDS, jobAccountsParts, SOURCE_IDS } from './account-parts.ts'

const STORED_PROFILES = {
  SOURCE: { accountIds: SOURCE_IDS, displayName: 'source-user' },
  DESTINATION: { accountIds: DESTINATION_IDS, displayName: 'destination-user' },
}
const ACCEPTED_CHECK = {
  status: 'accepted',
  accountIdsByRole: { SOURCE: SOURCE_IDS, DESTINATION: DESTINATION_IDS },
}

async function startedJob(): Promise<MemoryJobStorage> {
  const { jobStorage, jobAccounts } = jobAccountsParts()
  await jobAccounts.checkAndStore()
  return jobStorage
}

describe('JobAccounts when a job starts', () => {
  it('reads SOURCE and then DESTINATION, and stores both with the job', async () => {
    const { askedRoles, jobStorage, jobAccounts } = jobAccountsParts()

    expect(await jobAccounts.checkAndStore()).toEqual(ACCEPTED_CHECK)

    expect(askedRoles).toEqual(['SOURCE', 'DESTINATION'])
    expect(await jobStorage.accountProfileByRole()).toEqual(STORED_PROFILES)
  })

  it('refuses the same account twice, and stores nothing', async () => {
    const { jobStorage, jobAccounts } = jobAccountsParts({ DESTINATION: SOURCE_IDS })

    expect(await jobAccounts.checkAndStore()).toEqual({
      status: 'refused',
      refusal: { reason: 'same-account', accountId: 'source-account' },
    })

    expect(await jobStorage.accountProfileByRole()).toBeNull()
  })
})

describe('JobAccounts with one user id in two accounts', () => {
  it('accepts them, because only the account id counts', async () => {
    const destinationIds = { accountId: 'destination-account', userId: 'source-user' }
    const { jobAccounts } = jobAccountsParts({ DESTINATION: destinationIds })

    expect(await jobAccounts.checkAndStore()).toMatchObject({ status: 'accepted' })
  })
})

describe('JobAccounts when a job continues', () => {
  it('accepts the accounts the job started with', async () => {
    const { jobAccounts } = jobAccountsParts({}, await startedJob())

    expect(await jobAccounts.checkAndStore()).toEqual(ACCEPTED_CHECK)
  })

  it('refuses another SOURCE before it asks who DESTINATION is', async () => {
    const { askedRoles, jobStorage, jobAccounts } = jobAccountsParts(
      { SOURCE: OTHER_IDS, DESTINATION: OTHER_IDS },
      await startedJob(),
    )

    expect(await jobAccounts.checkAndStore()).toEqual({
      status: 'refused',
      refusal: {
        reason: 'different-account',
        role: 'SOURCE',
        accountId: 'other-account',
        storedAccountId: 'source-account',
      },
    })

    expect(askedRoles).toEqual(['SOURCE'])
    expect(await jobStorage.accountProfileByRole()).toEqual(STORED_PROFILES)
  })

  it.each([
    ['another account', OTHER_IDS],
    ["SOURCE's account", SOURCE_IDS],
  ])('refuses %s as DESTINATION, and keeps the stored ones', async (_name, accountIds) => {
    const { jobStorage, jobAccounts } = jobAccountsParts(
      { DESTINATION: accountIds },
      await startedJob(),
    )

    expect(await jobAccounts.checkAndStore()).toEqual({
      status: 'refused',
      refusal: {
        reason: 'different-account',
        role: 'DESTINATION',
        accountId: accountIds.accountId,
        storedAccountId: 'destination-account',
      },
    })

    expect(await jobStorage.accountProfileByRole()).toEqual(STORED_PROFILES)
  })
})
