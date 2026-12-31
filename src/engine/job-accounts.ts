import type { AccountIds, AccountIdsReader } from '../spotify/account-ids.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountIdByRole, JobStorage } from './job-storage.ts'

export type AccountRefusal =
  | { readonly reason: 'same-account'; readonly accountId: string }
  | {
      readonly reason: 'different-account'
      readonly role: Role
      readonly accountId: string
      readonly storedAccountId: string
    }

export type AccountIdsByRole = Readonly<Record<Role, AccountIds>>

export type AccountCheck =
  | { readonly status: 'accepted'; readonly accountIdsByRole: AccountIdsByRole }
  | { readonly status: 'refused'; readonly refusal: AccountRefusal }

function differentAccount(role: Role, accountId: string, storedAccountId: string): AccountCheck {
  return {
    status: 'refused',
    refusal: { reason: 'different-account', role, accountId, storedAccountId },
  }
}

export class JobAccounts {
  private readonly accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>
  private readonly jobStorage: JobStorage

  constructor(
    accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>,
    jobStorage: JobStorage,
  ) {
    this.accountIdsReaderByRole = accountIdsReaderByRole
    this.jobStorage = jobStorage
  }

  async checkAndStore(): Promise<AccountCheck> {
    const storedAccountIdByRole = await this.jobStorage.accountIdByRole()
    return storedAccountIdByRole === null
      ? this.startWithAccounts()
      : this.continueWithAccounts(storedAccountIdByRole)
  }

  private async startWithAccounts(): Promise<AccountCheck> {
    const source = await this.accountIdsReaderByRole.SOURCE.accountIds()
    const destination = await this.accountIdsReaderByRole.DESTINATION.accountIds()
    if (source.accountId === destination.accountId) {
      return {
        status: 'refused',
        refusal: { reason: 'same-account', accountId: source.accountId },
      }
    }
    await this.jobStorage.saveAccountIdByRole({
      SOURCE: source.accountId,
      DESTINATION: destination.accountId,
    })
    return { status: 'accepted', accountIdsByRole: { SOURCE: source, DESTINATION: destination } }
  }

  private async continueWithAccounts(
    storedAccountIdByRole: AccountIdByRole,
  ): Promise<AccountCheck> {
    const source = await this.accountIdsReaderByRole.SOURCE.accountIds()
    if (source.accountId !== storedAccountIdByRole.SOURCE) {
      return differentAccount('SOURCE', source.accountId, storedAccountIdByRole.SOURCE)
    }
    const destination = await this.accountIdsReaderByRole.DESTINATION.accountIds()
    if (destination.accountId !== storedAccountIdByRole.DESTINATION) {
      return differentAccount(
        'DESTINATION',
        destination.accountId,
        storedAccountIdByRole.DESTINATION,
      )
    }
    return { status: 'accepted', accountIdsByRole: { SOURCE: source, DESTINATION: destination } }
  }
}
