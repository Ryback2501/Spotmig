import type { HttpClient } from './http-client.ts'
import { type AccountAccess, sendSpotifyRequest, type SpotifyRequest } from './spotify-request.ts'

export class DestinationClient {
  private readonly accountAccess: AccountAccess

  constructor(httpClient: HttpClient, accessToken: string) {
    this.accountAccess = { role: 'DESTINATION', httpClient, accessToken }
  }

  send(request: SpotifyRequest): Promise<unknown> {
    return sendSpotifyRequest(this.accountAccess, request)
  }
}
