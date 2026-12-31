import type { AccountHttpClient } from './http-client.ts'
import { type AccountAccess, sendSpotifyRequest, type SpotifyRequest } from './spotify-request.ts'

export class DestinationClient {
  private readonly accountAccess: AccountAccess

  constructor(httpClient: AccountHttpClient) {
    this.accountAccess = { role: 'DESTINATION', httpClient }
  }

  send(request: SpotifyRequest): Promise<unknown> {
    return sendSpotifyRequest(this.accountAccess, request)
  }
}
