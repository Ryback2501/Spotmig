import type { HttpClient, HttpMethod } from './http-client.ts'

export const API_URL = 'https://api.spotify.com/v1'

export interface SpotifyRequest {
  readonly method: HttpMethod
  readonly path: string
  readonly query?: Readonly<Record<string, string>>
  readonly body?: unknown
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

  async send(request: SpotifyRequest): Promise<unknown> {
    const { method, path, query = {} } = request
    if (method !== 'GET') {
      throw new SourceWriteError(`${method} ${path} refused: the SOURCE account is never changed`)
    }
    const url = new URL(`${API_URL}${path}`)
    url.search = new URLSearchParams(query).toString()
    const response = await this.httpClient.send({
      method,
      url: url.href,
      accessToken: this.accessToken,
    })
    if (response.status !== 200) {
      const message = `${method} ${path} failed with status ${response.status}`
      throw new SpotifyRequestError(message, response.status)
    }
    return response.body
  }
}
