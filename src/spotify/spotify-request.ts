import type { HttpClient, HttpMethod, HttpResponse } from './http-client.ts'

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
  readonly role: Role
  readonly response: HttpResponse

  constructor(message: string, role: Role, response: HttpResponse) {
    super(message)
    this.status = response.status
    this.role = role
    this.response = response
  }
}

export interface AccountAccess {
  readonly role: Role
  readonly httpClient: HttpClient
  readonly accessToken: string
}

export async function sendSpotifyRequest(
  { role, httpClient, accessToken }: AccountAccess,
  { method, path, query = {}, body }: SpotifyRequest,
): Promise<unknown> {
  const url = new URL(`${API_URL}${path}`)
  url.search = new URLSearchParams(query).toString()
  const request = { method, url: url.href, accessToken }
  const response = await httpClient.send(body === undefined ? request : { ...request, body })
  if (response.status < 200 || response.status > 299) {
    const message = `${method} ${path} failed with status ${response.status}`
    throw new SpotifyRequestError(message, role, response)
  }
  return response.body
}
