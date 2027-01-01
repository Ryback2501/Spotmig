import type { AccountIds, AccountIdsReader } from '../spotify/account-ids.ts'
import { type Role, ROLES } from '../spotify/spotify-request.ts'
import type { AccountProfileByRole, JobStorage } from './job-storage.ts'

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
  | { readonly status: 'sign-in-needed'; readonly missingRoles: readonly Role[] }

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

  async missingRoles(): Promise<readonly Role[]> {
    const areSignedIn = await Promise.all(
      ROLES.map((role) => this.accountIdsReaderByRole[role].isSignedIn()),
    )
    return ROLES.filter((_role, index) => areSignedIn[index] === false)
  }

  async checkAndStore(): Promise<AccountCheck> {
    const missingRoles = await this.missingRoles()
    if (missingRoles.length > 0) {
      return { status: 'sign-in-needed', missingRoles }
    }
    const jobAccountByRole = await this.jobStorage.accountProfileByRole()
    return jobAccountByRole === null
      ? this.startWithAccounts()
      : this.continueWithAccounts(jobAccountByRole)
  }

  private async startWithAccounts(): Promise<AccountCheck> {
    const source = await this.accountIdsReaderByRole.SOURCE.knownOrReadProfile()
    const destination = await this.accountIdsReaderByRole.DESTINATION.knownOrReadProfile()
    const { accountId } = source.accountIds
    if (accountId === destination.accountIds.accountId) {
      return { status: 'refused', refusal: { reason: 'same-account', accountId } }
    }
    await this.jobStorage.saveAccountProfileByRole({ SOURCE: source, DESTINATION: destination })
    return {
      status: 'accepted',
      accountIdsByRole: { SOURCE: source.accountIds, DESTINATION: destination.accountIds },
    }
  }

  private async continueWithAccounts({
    SOURCE: jobSource,
    DESTINATION: jobDestination,
  }: AccountProfileByRole): Promise<AccountCheck> {
    const source = await this.accountIdsReaderByRole.SOURCE.accountIds()
    if (source.accountId !== jobSource.accountIds.accountId) {
      return differentAccount('SOURCE', source.accountId, jobSource.accountIds.accountId)
    }
    const destination = await this.accountIdsReaderByRole.DESTINATION.accountIds()
    if (destination.accountId !== jobDestination.accountIds.accountId) {
      const { accountId } = jobDestination.accountIds
      return differentAccount('DESTINATION', destination.accountId, accountId)
    }
    return { status: 'accepted', accountIdsByRole: { SOURCE: source, DESTINATION: destination } }
  }
}
