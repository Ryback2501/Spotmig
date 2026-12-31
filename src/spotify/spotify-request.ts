import type { HttpClient, HttpMethod } from './http-client.ts'

export const API_URL = 'https://api.spotify.com/v1'

export type Role = 'SOURCE' | 'DESTINATION'

export interface SpotifyRequest {
  readonly method: HttpMethod
  readonly path: string
  readonly query?: Readonly<Record<string, string>>
  readonly body?: unknown
}

export class SpotifyRequestError extends Error {
  override readonly name = 'SpotifyRequestError'
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function sendSpotifyRequest(
  httpClient: HttpClient,
  accessToken: string,
  { method, path, query = {}, body }: SpotifyRequest,
): Promise<unknown> {
  const url = new URL(`${API_URL}${path}`)
  url.search = new URLSearchParams(query).toString()
  const request = { method, url: url.href, accessToken }
  const response = await httpClient.send(body === undefined ? request : { ...request, body })
  if (response.status < 200 || response.status > 299) {
    const message = `${method} ${path} failed with status ${response.status}`
    throw new SpotifyRequestError(message, response.status)
  }
  return response.body
}
