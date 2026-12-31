import { describe, expect, it } from 'vitest'

import type { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { DESTINATION_IDS, OTHER_IDS, signedInAccounts, SOURCE_IDS } from './account-parts.ts'

const STORED_ACCOUNT_IDS = { SOURCE: 'source-account', DESTINATION: 'destination-account' }
const ACCEPTED = {
  status: 'accepted',
  accountIdsByRole: { SOURCE: SOURCE_IDS, DESTINATION: DESTINATION_IDS },
}

async function startedJob(): Promise<MemoryJobStorage> {
  const { jobStorage, jobAccounts } = signedInAccounts()
  await jobAccounts.check()
  return jobStorage
}

describe('JobAccounts when a job starts', () => {
  it('reads SOURCE and then DESTINATION, and stores both with the job', async () => {
    const { askedRoles, jobStorage, jobAccounts } = signedInAccounts()

    expect(await jobAccounts.check()).toEqual(ACCEPTED)

    expect(askedRoles).toEqual(['SOURCE', 'DESTINATION'])
    expect(await jobStorage.accountIdByRole()).toEqual(STORED_ACCOUNT_IDS)
  })

  it('refuses the same account twice, and stores nothing', async () => {
    const { jobStorage, jobAccounts } = signedInAccounts({ DESTINATION: SOURCE_IDS })

    expect(await jobAccounts.check()).toEqual({
      status: 'refused',
      refusal: { reason: 'same-account', accountId: 'source-account' },
    })

    expect(await jobStorage.accountIdByRole()).toBeNull()
  })
})

describe('JobAccounts with one user id in two accounts', () => {
  it('accepts them, because only the account id counts', async () => {
    const destinationIds = { accountId: 'destination-account', userId: 'source-user' }
    const { jobAccounts } = signedInAccounts({ DESTINATION: destinationIds })

    expect(await jobAccounts.check()).toMatchObject({ status: 'accepted' })
  })
})

describe('JobAccounts when a job continues', () => {
  it('accepts the accounts the job started with', async () => {
    const { jobAccounts } = signedInAccounts({}, await startedJob())

    expect(await jobAccounts.check()).toEqual(ACCEPTED)
  })

  it('refuses another SOURCE before it asks who DESTINATION is', async () => {
    const { askedRoles, jobStorage, jobAccounts } = signedInAccounts(
      { SOURCE: OTHER_IDS, DESTINATION: OTHER_IDS },
      await startedJob(),
    )

    expect(await jobAccounts.check()).toEqual({
      status: 'refused',
      refusal: {
        reason: 'different-account',
        role: 'SOURCE',
        accountId: 'other-account',
        storedAccountId: 'source-account',
      },
    })

    expect(askedRoles).toEqual(['SOURCE'])
    expect(await jobStorage.accountIdByRole()).toEqual(STORED_ACCOUNT_IDS)
  })

  it.each([
    ['another account', OTHER_IDS],
    ["SOURCE's account", SOURCE_IDS],
  ])('refuses %s as DESTINATION, and keeps the stored ones', async (_name, accountIds) => {
    const { jobStorage, jobAccounts } = signedInAccounts(
      { DESTINATION: accountIds },
      await startedJob(),
    )

    expect(await jobAccounts.check()).toEqual({
      status: 'refused',
      refusal: {
        reason: 'different-account',
        role: 'DESTINATION',
        accountId: accountIds.accountId,
        storedAccountId: 'destination-account',
      },
    })

    expect(await jobStorage.accountIdByRole()).toEqual(STORED_ACCOUNT_IDS)
  })
})
