import type { HttpClient } from './http-client.ts'
import { sendSpotifyRequest, type SpotifyRequest } from './spotify-request.ts'

export class SourceWriteError extends Error {
  override readonly name = 'SourceWriteError'
}

export class SourceClient {
  private readonly httpClient: HttpClient
  private readonly accessToken: string

  constructor(httpClient: HttpClient, accessToken: string) {
    this.httpClient = httpClient
    this.accessToken = accessToken
  }

  async send(request: SpotifyRequest): Promise<unknown> {
    const { method, path } = request
    if (method !== 'GET') {
      throw new SourceWriteError(`${method} ${path} refused: the SOURCE account is never changed`)
    }
    return sendSpotifyRequest(this.httpClient, this.accessToken, request)
  }
}
