import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens, TokenStorage } from '../spotify/token-storage.ts'

export class MemoryTokenStorage implements TokenStorage {
  readonly role: Role
  private savedTokens: AccountTokens | null

  constructor(role: Role, tokens: AccountTokens | null) {
    this.role = role
    this.savedTokens = tokens
  }

  tokens(): Promise<AccountTokens | null> {
    return Promise.resolve(this.savedTokens)
  }

  saveTokens(tokens: AccountTokens): Promise<void> {
    this.savedTokens = tokens
    return Promise.resolve()
  }

  deleteTokens(): Promise<void> {
    this.savedTokens = null
    return Promise.resolve()
  }
}
