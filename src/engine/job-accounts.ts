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
  private readonly readerByRole: Readonly<Record<Role, AccountIdsReader>>
  private readonly jobStorage: JobStorage

  constructor(readerByRole: Readonly<Record<Role, AccountIdsReader>>, jobStorage: JobStorage) {
    this.readerByRole = readerByRole
    this.jobStorage = jobStorage
  }

  async check(): Promise<AccountCheck> {
    const storedIdByRole = await this.jobStorage.accountIdByRole()
    return storedIdByRole === null
      ? this.checkAndStoreAccounts()
      : this.checkStoredAccounts(storedIdByRole)
  }

  private async checkAndStoreAccounts(): Promise<AccountCheck> {
    const source = await this.readerByRole.SOURCE.accountIds()
    const destination = await this.readerByRole.DESTINATION.accountIds()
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

  private async checkStoredAccounts(storedIdByRole: AccountIdByRole): Promise<AccountCheck> {
    const source = await this.readerByRole.SOURCE.accountIds()
    if (source.accountId !== storedIdByRole.SOURCE) {
      return differentAccount('SOURCE', source.accountId, storedIdByRole.SOURCE)
    }
    const destination = await this.readerByRole.DESTINATION.accountIds()
    if (destination.accountId !== storedIdByRole.DESTINATION) {
      return differentAccount('DESTINATION', destination.accountId, storedIdByRole.DESTINATION)
    }
    return { status: 'accepted', accountIdsByRole: { SOURCE: source, DESTINATION: destination } }
  }
}
