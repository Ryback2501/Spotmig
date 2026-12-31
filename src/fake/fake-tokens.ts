import type { Clock } from '../spotify/clock.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens } from '../spotify/token-storage.ts'

export const ACCESS_TOKEN_LIFETIME_SECONDS = 3600

interface FakeSignIn {
  readonly role: Role
  readonly accountToken: string
  readonly accessTokens: readonly string[]
  readonly refreshTokens: readonly string[]
  readonly expiresAt: number
  readonly canRefresh: boolean
}

export interface RefreshTokenOwner {
  readonly role: Role
  readonly refreshTokenNumber: number
}

export interface RefreshedTokens {
  readonly accessToken: string
  readonly lifetimeSeconds: number
  readonly refreshToken: string | null
}

function newToken(kind: 'access' | 'refresh', role: Role, number: number): string {
  return `fake-token-${kind}-${role.toLowerCase()}-${number}`
}

export class FakeTokens {
  private readonly clock: Clock
  private readonly refreshTokenUse: 'kept' | 'rotated'
  private readonly signInByRole = new Map<Role, FakeSignIn>()

  constructor(clock: Clock, refreshTokenUse: 'kept' | 'rotated') {
    this.clock = clock
    this.refreshTokenUse = refreshTokenUse
  }

  signIn(role: Role, accountToken: string): AccountTokens {
    const { accessTokens = [], refreshTokens = [] } = this.signInByRole.get(role) ?? {}
    const accessToken = newToken('access', role, accessTokens.length + 1)
    const refreshToken = newToken('refresh', role, refreshTokens.length + 1)
    const expiresAt = this.newExpiryTime()
    this.signInByRole.set(role, {
      role,
      accountToken,
      accessTokens: [...accessTokens, accessToken],
      refreshTokens: [...refreshTokens, refreshToken],
      expiresAt,
      canRefresh: true,
    })
    return { accessToken, expiresAt, refreshToken }
  }

  accountToken(accessToken: string): string | null {
    const signIn = this.signInWith(accessToken)
    return signIn !== undefined && this.clock.now() < signIn.expiresAt ? signIn.accountToken : null
  }

  accountRole(accessToken: string): Role | null {
    return this.signInWith(accessToken)?.role ?? null
  }

  refreshTokenOwner(refreshToken: string): RefreshTokenOwner | null {
    const signIn = this.signIns().find(({ refreshTokens }) => refreshTokens.includes(refreshToken))
    return signIn === undefined
      ? null
      : {
          role: signIn.role,
          refreshTokenNumber: signIn.refreshTokens.indexOf(refreshToken) + 1,
        }
  }

  refresh(refreshToken: string): RefreshedTokens | null {
    const signIn = this.signIns().find(({ refreshTokens }) => refreshTokens.at(-1) === refreshToken)
    if (signIn === undefined || !signIn.canRefresh) {
      return null
    }
    const { role, accessTokens, refreshTokens } = signIn
    const accessToken = newToken('access', role, accessTokens.length + 1)
    const newRefreshToken =
      this.refreshTokenUse === 'rotated'
        ? newToken('refresh', role, refreshTokens.length + 1)
        : null
    this.signInByRole.set(role, {
      ...signIn,
      accessTokens: [...accessTokens, accessToken],
      refreshTokens: newRefreshToken === null ? refreshTokens : [...refreshTokens, newRefreshToken],
      expiresAt: this.newExpiryTime(),
    })
    const lifetimeSeconds = ACCESS_TOKEN_LIFETIME_SECONDS
    return { accessToken, lifetimeSeconds, refreshToken: newRefreshToken }
  }

  refuseAccessToken(accessToken: string): void {
    const signIn = this.signInWith(accessToken)
    if (signIn !== undefined) {
      this.signInByRole.set(signIn.role, { ...signIn, expiresAt: this.clock.now() })
    }
  }

  refuseAllTokens(role: Role): void {
    const signIn = this.signInByRole.get(role)
    if (signIn !== undefined) {
      this.signInByRole.set(role, { ...signIn, expiresAt: this.clock.now(), canRefresh: false })
    }
  }

  private newExpiryTime(): number {
    return this.clock.now() + ACCESS_TOKEN_LIFETIME_SECONDS * 1000
  }

  private signIns(): readonly FakeSignIn[] {
    return [...this.signInByRole.values()]
  }

  private signInWith(accessToken: string): FakeSignIn | undefined {
    return this.signIns().find(({ accessTokens }) => accessTokens.at(-1) === accessToken)
  }
}
