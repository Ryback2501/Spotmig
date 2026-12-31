import type { Clock } from './clock.ts'
import type { Role } from './spotify-request.ts'
import type { TokenRefresh } from './token-refresh.ts'
import type { AccountTokens, TokenStorage } from './token-storage.ts'

export class SignInNeededError extends Error {
  override readonly name = 'SignInNeededError'
  readonly role: Role

  constructor(role: Role) {
    super(`the ${role} account has to sign in again`)
    this.role = role
  }
}

export class SignedInAccount {
  private readonly tokenStorage: TokenStorage
  private readonly tokenRefresh: TokenRefresh
  private readonly clock: Clock
  private pendingAccessToken: Promise<string> | null = null

  constructor(tokenStorage: TokenStorage, tokenRefresh: TokenRefresh, clock: Clock) {
    this.tokenStorage = tokenStorage
    this.tokenRefresh = tokenRefresh
    this.clock = clock
  }

  async accessToken(): Promise<string> {
    const { accessToken, expiresAt } = await this.storedTokens()
    return this.clock.now() < expiresAt ? accessToken : this.accessTokenAfterRefusal(accessToken)
  }

  accessTokenAfterRefusal(refusedAccessToken: string): Promise<string> {
    this.pendingAccessToken ??= this.newerAccessToken(refusedAccessToken).finally(() => {
      this.pendingAccessToken = null
    })
    return this.pendingAccessToken
  }

  private async storedTokens(): Promise<AccountTokens> {
    const tokens = await this.tokenStorage.tokens()
    if (tokens === null) {
      throw new SignInNeededError(this.tokenStorage.role)
    }
    return tokens
  }

  private async newerAccessToken(refusedAccessToken: string): Promise<string> {
    const { accessToken, refreshToken } = await this.storedTokens()
    if (accessToken !== refusedAccessToken) {
      return accessToken
    }
    const outcome = await this.tokenRefresh.refresh(refreshToken)
    if (outcome.status === 'invalid-grant') {
      await this.tokenStorage.deleteTokens()
      throw new SignInNeededError(this.tokenStorage.role)
    }
    await this.tokenStorage.saveTokens({
      accessToken: outcome.accessToken,
      expiresAt: this.clock.now() + outcome.lifetimeMilliseconds,
      refreshToken: outcome.refreshToken ?? refreshToken,
    })
    return outcome.accessToken
  }
}
