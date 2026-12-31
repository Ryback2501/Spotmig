import type { HttpClient, HttpMethod } from './http-client.ts'

export const API_URL = 'https://api.spotify.com/v1'

export interface SpotifyRequest {
  readonly method: HttpMethod
  readonly path: string
  readonly query?: Readonly<Record<string, string>>
}

export class SourceWriteError extends Error {
  override readonly name = 'SourceWriteError'
}

export class SpotifyRequestError extends Error {
  override readonly name = 'SpotifyRequestError'
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export class SourceClient {
  private readonly httpClient: HttpClient
  private readonly accessToken: string

  constructor(httpClient: HttpClient, accessToken: string) {
    this.httpClient = httpClient
    this.accessToken = accessToken
  }

  send(request: SpotifyRequest): Promise<unknown> {
    const parts = [request.method, request.path, typeof this.httpClient, this.accessToken.length]
    return Promise.reject(new Error(`not implemented: ${parts.join(' ')}`))
  }
}
