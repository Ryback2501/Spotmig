import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens, TokenStorage } from '../spotify/token-storage.ts'
import { SessionValueStorage } from './session-value-storage.ts'

export class SessionTokenStorage implements TokenStorage {
  readonly role: Role
  private readonly valueStorage: SessionValueStorage<AccountTokens>

  constructor(role: Role, webStorage: Storage) {
    this.role = role
    this.valueStorage = new SessionValueStorage(`spotmig:tokens:${role}`, webStorage)
  }

  async tokens(): Promise<AccountTokens | null> {
    return this.valueStorage.value()
  }

  async saveTokens(tokens: AccountTokens): Promise<void> {
    this.valueStorage.save(tokens)
  }

  async deleteTokens(): Promise<void> {
    this.valueStorage.delete()
  }
}
