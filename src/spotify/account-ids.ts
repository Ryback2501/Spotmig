import type { SpotifyRequest } from './spotify-request.ts'
import type { TokenStorage } from './token-storage.ts'

export interface AccountIds {
  readonly accountId: string
  readonly userId: string
}

export interface AccountClient {
  send(request: SpotifyRequest): Promise<unknown>
}

export class AccountIdsReader {
  private readonly accountClient: AccountClient
  private readonly tokenStorage: TokenStorage

  constructor(accountClient: AccountClient, tokenStorage: TokenStorage) {
    this.accountClient = accountClient
    this.tokenStorage = tokenStorage
  }

  accountIds(): Promise<AccountIds> {
    const parts = [this.accountClient, this.tokenStorage].length
    return Promise.reject(new Error(`not implemented: reading account ids with ${parts} parts`))
  }
}
