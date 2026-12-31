import type { Role } from './spotify-request.ts'

export interface AccountTokens {
  readonly accessToken: string
  readonly expiresAt: number
  readonly refreshToken: string
}

export interface TokenStorage {
  readonly role: Role
  tokens(): Promise<AccountTokens | null>
  saveTokens(tokens: AccountTokens): Promise<void>
  deleteTokens(): Promise<void>
}
