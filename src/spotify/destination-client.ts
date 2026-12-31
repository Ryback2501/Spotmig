import type { HttpClient } from './http-client.ts'
import { sendSpotifyRequest, type SpotifyRequest } from './spotify-request.ts'

export class DestinationClient {
  private readonly httpClient: HttpClient
  private readonly accessToken: string

  constructor(httpClient: HttpClient, accessToken: string) {
    this.httpClient = httpClient
    this.accessToken = accessToken
  }

  send(request: SpotifyRequest): Promise<unknown> {
    return sendSpotifyRequest(this.httpClient, this.accessToken, request)
  }
}
