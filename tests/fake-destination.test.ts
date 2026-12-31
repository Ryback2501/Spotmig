import { describe, expect, it } from 'vitest'

import { demoAccount } from '../src/fake/demo-account.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import type { HttpMethod, HttpResponse } from '../src/spotify/http-client.ts'
import { textField } from '../src/spotify/json-fields.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'

function smallSpotify(): FakeSpotify {
  return new FakeSpotify(sourceWith(playlistOf({ entries: [trackEntry('a'), trackEntry('b')] })))
}

function send(
  fakeSpotify: FakeSpotify,
  [method, path]: readonly [HttpMethod, string],
  body?: unknown,
): Promise<HttpResponse> {
  return fakeSpotify.send({
    method,
    url: `https://api.spotify.com/v1${path}`,
    accessToken: 'fake-token-destination',
    body,
  })
}

async function newPlaylistId(fakeSpotify: FakeSpotify, name: string): Promise<string> {
  return textField((await send(fakeSpotify, ['POST', '/me/playlists'], { name })).body, 'id')
}

describe('the demo DESTINATION', () => {
  it('is another account than SOURCE, with no playlists and an empty library', () => {
    const { accessToken, accountId, userId, playlists, library } = demoDestination()

    expect(accessToken).toBe('fake-token-destination')
    expect(accountId).not.toBe(demoAccount().accountId)
    expect(userId).not.toBe(demoAccount().userId)
    expect(playlists).toEqual([])
    expect(Object.values(library).flat()).toEqual([])
  })
})

describe('FakeSpotify for DESTINATION', () => {
  it('lists no playlists of SOURCE', async () => {
    const response = await send(smallSpotify(), ['GET', '/me/playlists?limit=50'])

    expect(response).toMatchObject({ status: 200, body: { items: [], total: 0, next: null } })
  })

  it('creates a playlist with a new id and lists it', async () => {
    const fakeSpotify = smallSpotify()
    const details = { name: 'Mix', public: false, collaborative: true, description: 'Our songs' }

    const response = await send(fakeSpotify, ['POST', '/me/playlists'], details)

    expect(response).toMatchObject({ status: 201, body: details })
    const id = textField(response.body, 'id')
    expect((await send(fakeSpotify, ['GET', '/me/playlists'])).body).toMatchObject({
      items: [{ id, ...details, owner: { id: 'destination' } }],
    })
    expect(await newPlaylistId(fakeSpotify, 'Mix')).not.toBe(id)
  })

  it('adds items at the end, in order, and keeps duplicates', async () => {
    const fakeSpotify = smallSpotify()
    const path = `/playlists/${await newPlaylistId(fakeSpotify, 'Mix')}/items`
    const firstUris = ['spotify:track:b', 'spotify:track:a']

    const response = await send(fakeSpotify, ['POST', path], { uris: firstUris })
    await send(fakeSpotify, ['POST', path], { uris: ['spotify:track:b'] })

    expect(response.status).toBe(201)
    expect(fakeSpotify.destinationPlaylists()).toMatchObject([
      {
        name: 'Mix',
        entries: [{ item: { name: 'b' } }, { item: { name: 'a' } }, { item: { name: 'b' } }],
      },
    ])
  })

  it('takes 100 items at once, and refuses 101 without adding any', async () => {
    const fakeSpotify = smallSpotify()
    const path = `/playlists/${await newPlaylistId(fakeSpotify, 'Mix')}/items`
    const uris = Array.from({ length: 101 }, () => 'spotify:track:a')

    const refusedResponse = await send(fakeSpotify, ['POST', path], { uris })

    expect(refusedResponse).toMatchObject({
      status: 400,
      body: { error: { reason: 'over-limit' } },
    })
    expect(fakeSpotify.destinationPlaylists()[0]?.entries).toEqual([])
    expect((await send(fakeSpotify, ['POST', path], { uris: uris.slice(1) })).status).toBe(201)
  })

  it('refuses an item it does not know, and a playlist that is not there', async () => {
    const fakeSpotify = smallSpotify()
    const path = `/playlists/${await newPlaylistId(fakeSpotify, 'Mix')}/items`

    const unknownItem = await send(fakeSpotify, ['POST', path], { uris: ['spotify:local:x'] })
    const unknownPlaylist = await send(fakeSpotify, ['POST', '/playlists/mix/items'], { uris: [] })

    expect(unknownItem).toMatchObject({ status: 400, body: { error: { reason: 'unknown-item' } } })
    expect(unknownPlaylist).toMatchObject({ status: 404, body: { error: { reason: 'not-found' } } })
  })
})
