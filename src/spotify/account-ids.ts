import { field, textField } from './json-fields.ts'
import { type Role, ROLES, type SpotifyRequest } from './spotify-request.ts'
import type { AccountTokens, TokenStorage } from './token-storage.ts'

export const ACCOUNT_REQUEST: SpotifyRequest = { method: 'GET', path: '/me' }

export interface AccountIds {
  readonly accountId: string
  readonly userId: string
}

export interface AccountProfile {
  readonly accountIds: AccountIds
  readonly displayName: string
}

export interface AccountClient {
  send(request: SpotifyRequest): Promise<unknown>
}

export function knownProfile({ accountIds, displayName }: AccountTokens): AccountProfile | null {
  return accountIds === undefined || displayName === undefined ? null : { accountIds, displayName }
}

export class AccountIdsReader {
  private readonly accountClient: AccountClient
  private readonly tokenStorage: TokenStorage

  constructor(accountClient: AccountClient, tokenStorage: TokenStorage) {
    this.accountClient = accountClient
    this.tokenStorage = tokenStorage
  }

  async isSignedIn(): Promise<boolean> {
    return (await this.tokenStorage.tokens()) !== null
  }

  signOut(): Promise<void> {
    return this.tokenStorage.deleteTokens()
  }

  async accountIds(): Promise<AccountIds> {
    const tokens = await this.tokenStorage.tokens()
    return tokens?.accountIds ?? (await this.accountProfile()).accountIds
  }

  async knownOrReadProfile(): Promise<AccountProfile> {
    const tokens = await this.tokenStorage.tokens()
    return (tokens === null ? null : knownProfile(tokens)) ?? this.accountProfile()
  }

  async accountProfile(): Promise<AccountProfile> {
    const body = await this.accountClient.send(ACCOUNT_REQUEST)
    const accountIds = { accountId: textField(body, 'account_id'), userId: textField(body, 'id') }
    const nameInBody = field(body, 'display_name')
    const displayName = typeof nameInBody === 'string' ? nameInBody : accountIds.userId
    const tokens = await this.tokenStorage.tokens()
    if (tokens !== null) {
      await this.tokenStorage.saveTokens({ ...tokens, accountIds, displayName })
    }
    return { accountIds, displayName }
  }
}

export async function missingRoles(
  accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>,
): Promise<readonly Role[]> {
  const areSignedIn = await Promise.all(
    ROLES.map((role) => accountIdsReaderByRole[role].isSignedIn()),
  )
  return ROLES.filter((_role, index) => areSignedIn[index] === false)
}
