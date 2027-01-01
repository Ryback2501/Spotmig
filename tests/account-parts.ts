import { JobAccounts } from '../src/engine/job-accounts.ts'
import type { FakeAccount } from '../src/fake/fake-account.ts'
import { type AccountIds, AccountIdsReader } from '../src/spotify/account-ids.ts'
import type { Role, SpotifyRequest } from '../src/spotify/spotify-request.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'
import { MemoryTokenStorage } from '../src/storage/memory-token-storage.ts'
import { FIRST_TOKENS } from './signed-in-parts.ts'

export const SOURCE_IDS: AccountIds = { accountId: 'source-account', userId: 'source-user' }
export const DESTINATION_IDS: AccountIds = {
  accountId: 'destination-account',
  userId: 'destination-user',
}
export const OTHER_IDS: AccountIds = { accountId: 'other-account', userId: 'other-user' }

export function accountIdsOf({ accountId, userId }: FakeAccount): AccountIds {
  return { accountId, userId }
}

export type AccountOutcome = AccountIds | Error

export class ScriptedAccountClient {
  readonly requests: SpotifyRequest[] = []
  private readonly outcome: AccountOutcome

  constructor(outcome: AccountOutcome) {
    this.outcome = outcome
  }

  send(request: SpotifyRequest): Promise<unknown> {
    this.requests.push(request)
    return this.outcome instanceof Error
      ? Promise.reject(this.outcome)
      : Promise.resolve({ account_id: this.outcome.accountId, id: this.outcome.userId })
  }
}

export function jobAccountsParts(
  outcomeByRole: Partial<Record<Role, AccountOutcome>> = {},
  jobStorage = new MemoryJobStorage(),
) {
  const askedRoles: Role[] = []
  const tokenStorageByRole = {
    SOURCE: new MemoryTokenStorage('SOURCE', FIRST_TOKENS),
    DESTINATION: new MemoryTokenStorage('DESTINATION', FIRST_TOKENS),
  }
  const readerOf = (role: Role, usualIds: AccountIds): AccountIdsReader => {
    const accountClient = new ScriptedAccountClient(outcomeByRole[role] ?? usualIds)
    const loggingClient = {
      send: (request: SpotifyRequest) => {
        askedRoles.push(role)
        return accountClient.send(request)
      },
    }
    return new AccountIdsReader(loggingClient, tokenStorageByRole[role])
  }
  const accountIdsReaderByRole = {
    SOURCE: readerOf('SOURCE', SOURCE_IDS),
    DESTINATION: readerOf('DESTINATION', DESTINATION_IDS),
  }
  return {
    askedRoles,
    jobStorage,
    tokenStorageByRole,
    jobAccounts: new JobAccounts(accountIdsReaderByRole, jobStorage),
  }
}
