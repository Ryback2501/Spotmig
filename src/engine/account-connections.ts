import type { AccountIdsReader, AccountProfile } from '../spotify/account-ids.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens, TokenStorage } from '../spotify/token-storage.ts'

export type AccountConnection =
  | { readonly status: 'connected'; readonly accountProfile: AccountProfile }
  | { readonly status: 'same-account' }

export class AccountConnections {
  private readonly signIn: (role: Role) => Promise<AccountTokens>
  private readonly tokenStorageByRole: Readonly<Record<Role, TokenStorage>>
  private readonly accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>

  constructor(
    signIn: (role: Role) => Promise<AccountTokens>,
    tokenStorageByRole: Readonly<Record<Role, TokenStorage>>,
    accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>,
  ) {
    this.signIn = signIn
    this.tokenStorageByRole = tokenStorageByRole
    this.accountIdsReaderByRole = accountIdsReaderByRole
  }

  async connect(role: Role): Promise<AccountConnection> {
    const tokenStorage = this.tokenStorageByRole[role]
    await tokenStorage.saveTokens(await this.signIn(role))
    const accountProfile = await this.accountIdsReaderByRole[role].accountProfile()
    const otherTokens = await this.tokenStorageByRole[otherRole(role)].tokens()
    if (otherTokens?.accountIds?.accountId === accountProfile.accountIds.accountId) {
      await tokenStorage.deleteTokens()
      return { status: 'same-account' }
    }
    return { status: 'connected', accountProfile }
  }

  async signInAgain(role: Role): Promise<void> {
    await this.tokenStorageByRole[role].saveTokens(await this.signIn(role))
  }
}

function otherRole(role: Role): Role {
  return role === 'SOURCE' ? 'DESTINATION' : 'SOURCE'
}
