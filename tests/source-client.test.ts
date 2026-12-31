import { describe, expect, it } from 'vitest'

import type { HttpClient, HttpRequest, HttpResponse } from '../src/spotify/http-client.ts'
import { SourceClient, SourceWriteError } from '../src/spotify/source-client.ts'
import { SpotifyRequestError } from '../src/spotify/spotify-request.ts'
import { withToken } from './with-token.ts'

class RecordingHttpClient implements HttpClient {
  readonly requests: HttpRequest[] = []
  private readonly response: HttpResponse

  constructor(response: HttpResponse) {
    this.response = response
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    this.requests.push(request)
    return Promise.resolve(this.response)
  }
}

describe('SourceClient', () => {
  it('sends a GET with the SOURCE token and returns the body', async () => {
    const httpClient = new RecordingHttpClient({ status: 200, body: { id: 'source-user' } })
    const client = new SourceClient(withToken(httpClient, 'source-token'))

    const body = await client.send({ method: 'GET', path: '/me/playlists', query: { limit: '50' } })

    expect(body).toEqual({ id: 'source-user' })
    expect(httpClient.requests).toEqual([
      {
        method: 'GET',
        url: 'https://api.spotify.com/v1/me/playlists?limit=50',
        accessToken: 'source-token',
      },
    ])
  })

  it.each(['POST', 'PUT', 'DELETE'] as const)('refuses a %s before sending it', async (method) => {
    const httpClient = new RecordingHttpClient({ status: 200, body: {} })
    const client = new SourceClient(withToken(httpClient, 'source-token'))

    await expect(client.send({ method, path: '/me/playlists' })).rejects.toThrow(SourceWriteError)

    expect(httpClient.requests).toEqual([])
  })

  it('fails with the status and the request when Spotify refuses', async () => {
    const httpClient = new RecordingHttpClient({ status: 404, body: {} })
    const client = new SourceClient(withToken(httpClient, 'source-token'))

    const answer = client.send({ method: 'GET', path: '/playlists/missing' })

    await expect(answer).rejects.toThrow(SpotifyRequestError)
    await expect(answer).rejects.toThrow(/GET \/playlists\/missing.*404/)
  })

  it('says that SOURCE was refused, and with which response', async () => {
    const httpClient = new RecordingHttpClient({ status: 429, body: {}, retryAfter: '7' })
    const client = new SourceClient(withToken(httpClient, 'source-token'))

    const response = client.send({ method: 'GET', path: '/me' })

    await expect(response).rejects.toMatchObject({
      role: 'SOURCE',
      response: { status: 429, retryAfter: '7' },
    })
  })
})
