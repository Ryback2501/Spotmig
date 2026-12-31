import type { AccountIds, AccountIdsReader } from '../spotify/account-ids.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { JobStorage } from './job-storage.ts'

export type AccountRefusal =
  | { readonly reason: 'same-account'; readonly accountId: string }
  | {
      readonly reason: 'different-account'
      readonly role: Role
      readonly accountId: string
      readonly storedAccountId: string
    }

export type AccountCheck =
  | { readonly status: 'accepted'; readonly accountIdsByRole: Readonly<Record<Role, AccountIds>> }
  | { readonly status: 'refused'; readonly refusal: AccountRefusal }

export class JobAccounts {
  private readonly readerByRole: Readonly<Record<Role, AccountIdsReader>>
  private readonly jobStorage: JobStorage

  constructor(readerByRole: Readonly<Record<Role, AccountIdsReader>>, jobStorage: JobStorage) {
    this.readerByRole = readerByRole
    this.jobStorage = jobStorage
  }

  check(): Promise<AccountCheck> {
    const parts = [this.readerByRole, this.jobStorage].length
    return Promise.reject(new Error(`not implemented: checking the accounts with ${parts} parts`))
  }
}
