import type { AccountHttpClient } from './http-client.ts'
import { type AccountAccess, sendSpotifyRequest, type SpotifyRequest } from './spotify-request.ts'

export class SourceWriteError extends Error {
  override readonly name = 'SourceWriteError'
}

export class SourceClient {
  private readonly accountAccess: AccountAccess

  constructor(httpClient: AccountHttpClient) {
    this.accountAccess = { role: 'SOURCE', httpClient }
  }

  async send(request: SpotifyRequest): Promise<unknown> {
    const { method, path } = request
    if (method !== 'GET') {
      throw new SourceWriteError(`${method} ${path} refused: the SOURCE account is never changed`)
    }
    return sendSpotifyRequest(this.accountAccess, request)
  }
}
