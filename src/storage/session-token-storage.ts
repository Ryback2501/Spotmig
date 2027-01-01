import type { Role } from '../spotify/spotify-request.ts'
import type { AccountTokens, TokenStorage } from '../spotify/token-storage.ts'
import { SessionRecord } from './session-record.ts'

export class SessionTokenStorage implements TokenStorage {
  readonly role: Role
  private readonly sessionRecord: SessionRecord<AccountTokens>

  constructor(role: Role, webStorage: Storage) {
    this.role = role
    this.sessionRecord = new SessionRecord(`spotmig:tokens:${role}`, webStorage)
  }

  async tokens(): Promise<AccountTokens | null> {
    return this.sessionRecord.value()
  }

  async saveTokens(tokens: AccountTokens): Promise<void> {
    this.sessionRecord.save(tokens)
  }

  async deleteTokens(): Promise<void> {
    this.sessionRecord.delete()
  }
}
