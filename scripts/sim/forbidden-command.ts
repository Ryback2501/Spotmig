import { demoAccount } from '../../src/fake/demo-account.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import type { HttpClient, HttpMethod } from '../../src/spotify/http-client.ts'
import { field, textField } from '../../src/spotify/json-fields.ts'
import { SourceClient, SourceWriteError } from '../../src/spotify/source-client.ts'
import { API_URL } from '../../src/spotify/spotify-request.ts'

const REFUSED_BY_SPOTIFY: readonly (readonly [HttpMethod, string])[] = [
  ['POST', '/users/source/playlists'],
  ['GET', '/playlists/road-trip/tracks'],
  ['POST', '/playlists/road-trip/tracks'],
  ['PUT', '/playlists/road-trip/tracks'],
  ['DELETE', '/playlists/road-trip/tracks'],
  ['PUT', '/me/tracks'],
  ['PUT', '/me/albums'],
  ['PUT', '/me/shows'],
  ['PUT', '/me/episodes'],
  ['PUT', '/me/audiobooks'],
  ['PUT', '/me/following'],
  ['PUT', '/playlists/road-trip/followers'],
  ['GET', '/playlists/road-trip/items?limit=101'],
]

async function clientOutcome(httpClient: HttpClient): Promise<string> {
  const sourceClient = new SourceClient(httpClient, demoAccount().accessToken)
  try {
    await sourceClient.send({ method: 'POST', path: '/me/playlists' })
    return 'not refused'
  } catch (error) {
    if (error instanceof SourceWriteError) {
      return 'refused before sending'
    }
    throw error
  }
}

async function spotifyOutcome(
  httpClient: HttpClient,
  method: HttpMethod,
  path: string,
): Promise<string> {
  const url = `${API_URL}${path}`
  const { status, body } = await httpClient.send({
    method,
    url,
    accessToken: demoAccount().accessToken,
  })
  return status === 200 ? 'not refused' : textField(field(body, 'error'), 'reason')
}

export async function forbiddenReport(): Promise<string> {
  const fakeSpotify = new FakeSpotify(demoAccount())
  const lines = [
    `POST /me/playlists with the SOURCE client: ${await clientOutcome(fakeSpotify)}`,
    `POST /me/playlists sent directly: ${await spotifyOutcome(fakeSpotify, 'POST', '/me/playlists')}`,
  ]
  for (const [method, path] of REFUSED_BY_SPOTIFY) {
    lines.push(`${method} ${path}: ${await spotifyOutcome(fakeSpotify, method, path)}`)
  }
  return lines.join('\n')
}
