import {
  type AccountIdsReader,
  type AccountProfile,
  knownProfile,
  missingRoles,
} from '../spotify/account-ids.ts'
import { NetworkError } from '../spotify/http-client.ts'
import { saysRateLimit } from '../spotify/rate-limit.ts'
import { isUncertain } from '../spotify/request-retries.ts'
import { type Role, SpotifyRequestError } from '../spotify/spotify-request.ts'
import type { AccountTokens, TokenStorage } from '../spotify/token-storage.ts'

export type AccountConnection =
  | { readonly status: 'connected'; readonly accountProfile: AccountProfile }
  | { readonly status: 'same-account'; readonly accountProfile: AccountProfile }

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
    await this.signInAgain(role)
    return this.checkConnection(role)
  }

  async restoreConnection(role: Role): Promise<AccountConnection | null> {
    const tokens = await this.tokenStorageByRole[role].tokens()
    if (tokens === null) {
      return null
    }
    const accountProfile = knownProfile(tokens)
    return accountProfile === null
      ? this.checkConnection(role)
      : { status: 'connected', accountProfile }
  }

  async signInAgain(role: Role): Promise<void> {
    await this.tokenStorageByRole[role].saveTokens(await this.signIn(role))
  }

  missingRoles(): Promise<readonly Role[]> {
    return missingRoles(this.accountIdsReaderByRole)
  }

  async signOutOtherAccount(
    role: Role,
    { accountIds: { accountId } }: AccountProfile,
  ): Promise<AccountProfile | null> {
    const tokens = await this.tokenStorageByRole[role].tokens()
    if (tokens === null) {
      return null
    }
    const usedAccount = knownProfile(tokens) ?? (await this.readNewProfile(role))
    if (usedAccount.accountIds.accountId === accountId) {
      return null
    }
    await this.tokenStorageByRole[role].deleteTokens()
    return usedAccount
  }

  private async checkConnection(role: Role): Promise<AccountConnection> {
    const accountProfile = await this.readNewProfile(role)
    const otherTokens = await this.tokenStorageByRole[otherRole(role)].tokens()
    if (otherTokens?.accountIds?.accountId === accountProfile.accountIds.accountId) {
      await this.tokenStorageByRole[role].deleteTokens()
      return { status: 'same-account', accountProfile }
    }
    return { status: 'connected', accountProfile }
  }

  private async readNewProfile(role: Role): Promise<AccountProfile> {
    try {
      return await this.accountIdsReaderByRole[role].accountProfile()
    } catch (error) {
      if (!isTemporary(error)) {
        await this.tokenStorageByRole[role].deleteTokens()
      }
      throw error
    }
  }
}

export function isTemporary(error: unknown): boolean {
  return (
    error instanceof NetworkError ||
    (error instanceof SpotifyRequestError &&
      (isUncertain(error.response) || saysRateLimit(error.response)))
  )
}

function otherRole(role: Role): Role {
  return role === 'SOURCE' ? 'DESTINATION' : 'SOURCE'
}
