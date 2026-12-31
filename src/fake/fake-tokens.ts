import type { Clock } from '../spotify/clock.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens } from '../spotify/token-storage.ts'

export class FakeTokens {
  private readonly clock: Clock
  private readonly refreshTokenUse: 'kept' | 'rotated'

  constructor(clock: Clock, refreshTokenUse: 'kept' | 'rotated') {
    this.clock = clock
    this.refreshTokenUse = refreshTokenUse
  }

  signIn(role: Role, accessToken: string): AccountTokens {
    const use = this.refreshTokenUse
    throw new Error(`not implemented: ${role}, ${accessToken}, ${use}, ${this.clock.now()}`)
  }

  rejectAccessToken(accessToken: string): void {
    throw new Error(`not implemented: rejecting ${accessToken}`)
  }

  rejectAllTokens(role: Role): void {
    throw new Error(`not implemented: rejecting the tokens of ${role}`)
  }
}
