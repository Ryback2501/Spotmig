import type { Clock } from './clock.ts'
import type { Role } from './spotify-request.ts'
import type { TokenRefresh } from './token-refresh.ts'
import type { TokenStorage } from './token-storage.ts'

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

  constructor(tokenStorage: TokenStorage, tokenRefresh: TokenRefresh, clock: Clock) {
    this.tokenStorage = tokenStorage
    this.tokenRefresh = tokenRefresh
    this.clock = clock
  }

  accessToken(): Promise<string> {
    const parts = [this.tokenStorage, this.tokenRefresh, this.clock].length
    return Promise.reject(new Error(`not implemented: a valid token from ${parts} parts`))
  }

  accessTokenAfterRefusal(refusedAccessToken: string): Promise<string> {
    return Promise.reject(new Error(`not implemented: a token instead of ${refusedAccessToken}`))
  }
}
