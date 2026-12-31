import { describe, expect, it } from 'vitest'

import { DestinationClient } from '../src/spotify/destination-client.ts'
import type { HttpClient, HttpRequest } from '../src/spotify/http-client.ts'
import { withToken } from './with-token.ts'

function clientAnswering(status: number, requests: HttpRequest[] = []): DestinationClient {
  const httpClient: HttpClient = {
    send: (request) => {
      requests.push(request)
      return Promise.resolve({ status, body: { id: 'new-playlist' } })
    },
  }
  return new DestinationClient(withToken(httpClient, 'destination-token'))
}

describe('DestinationClient', () => {
  it('sends a write with its body and the DESTINATION token, and returns the response', async () => {
    const requests: HttpRequest[] = []

    const response = await clientAnswering(201, requests).send({
      method: 'POST',
      path: '/me/playlists',
      body: { name: 'Mix' },
    })

    expect(response).toEqual({ id: 'new-playlist' })
    expect(requests).toEqual([
      {
        method: 'POST',
        url: 'https://api.spotify.com/v1/me/playlists',
        accessToken: 'destination-token',
        body: { name: 'Mix' },
      },
    ])
  })

  it('sends a read without a body', async () => {
    const requests: HttpRequest[] = []

    await clientAnswering(200, requests).send({
      method: 'GET',
      path: '/me/playlists',
      query: { limit: '50' },
    })

    expect(requests).toEqual([
      {
        method: 'GET',
        url: 'https://api.spotify.com/v1/me/playlists?limit=50',
        accessToken: 'destination-token',
      },
    ])
  })

  it('fails with the status and the request when Spotify refuses', async () => {
    const response = clientAnswering(403).send({ method: 'POST', path: '/me/playlists' })

    await expect(response).rejects.toMatchObject({ name: 'SpotifyRequestError', status: 403 })
    await expect(response).rejects.toThrow(/POST \/me\/playlists.*403/)
  })

  it('says that DESTINATION was refused, and with which response', async () => {
    const response = clientAnswering(403).send({ method: 'POST', path: '/me/playlists' })

    await expect(response).rejects.toMatchObject({
      role: 'DESTINATION',
      response: { status: 403, body: { id: 'new-playlist' } },
    })
  })
})
