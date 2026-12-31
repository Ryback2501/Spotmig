import type { HttpClient } from './http-client.ts'
import type { SpotifyRequest } from './source-client.ts'

export class DestinationClient {
  private readonly httpClient: HttpClient
  private readonly accessToken: string

  constructor(httpClient: HttpClient, accessToken: string) {
    this.httpClient = httpClient
    this.accessToken = accessToken
  }

  send({ method }: SpotifyRequest): Promise<unknown> {
    const parts = [method, typeof this.httpClient, typeof this.accessToken]
    return Promise.reject(new Error(`not implemented: sending ${parts.join(' ')}`))
  }
}
