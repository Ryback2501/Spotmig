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

async function newPlaylistPath(
  fakeSpotify: FakeSpotify,
  name: string,
  uris: readonly string[],
): Promise<string> {
  const path = `/playlists/${await newPlaylistId(fakeSpotify, name)}/items`
  await send(fakeSpotify, ['POST', path], { uris })
  return path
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

  it('inserts items at a position, and refuses one after the end', async () => {
    const fakeSpotify = smallSpotify()
    const path = `/playlists/${await newPlaylistId(fakeSpotify, 'Mix')}/items`
    await send(fakeSpotify, ['POST', path], { uris: ['spotify:track:a', 'spotify:track:a'] })
    const uris = ['spotify:track:b']

    const response = await send(fakeSpotify, ['POST', path], { uris, position: 1 })
    const lateResponse = await send(fakeSpotify, ['POST', path], { uris, position: 4 })

    expect([response.status, lateResponse.status]).toEqual([201, 400])
    expect(fakeSpotify.destinationPlaylists()).toMatchObject([
      { entries: [{ item: { name: 'a' } }, { item: { name: 'b' } }, { item: { name: 'a' } }] },
    ])
  })

  it('refuses every batch with a chosen item, in that playlist only, until it accepts it', async () => {
    const fakeSpotify = smallSpotify()
    const mixPath = `/playlists/${await newPlaylistId(fakeSpotify, 'Mix')}/items`
    const rockPath = `/playlists/${await newPlaylistId(fakeSpotify, 'Rock')}/items`
    const body = { uris: ['spotify:track:a', 'spotify:track:b'] }
    fakeSpotify.refuseAddition('Mix', 'spotify:track:b')

    const refusedResponse = await send(fakeSpotify, ['POST', mixPath], body)
    const otherResponse = await send(fakeSpotify, ['POST', rockPath], body)
    fakeSpotify.acceptRefusedItems()
    const laterResponse = await send(fakeSpotify, ['POST', mixPath], body)

    expect(refusedResponse).toMatchObject({
      status: 400,
      body: { error: { reason: 'refused-item' } },
    })
    expect([otherResponse.status, laterResponse.status]).toEqual([201, 201])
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

describe('FakeSpotify reading a playlist of DESTINATION back', () => {
  const uris = ['spotify:track:b', 'spotify:track:a', 'spotify:track:b']

  it('answers with its items by pages, and only the fields asked for', async () => {
    const fakeSpotify = smallSpotify()
    const path = await newPlaylistPath(fakeSpotify, 'Mix', uris)

    const firstPage = await send(fakeSpotify, [
      'GET',
      `${path}?limit=2&fields=next,items(item(uri))`,
    ])
    const lastPage = await send(fakeSpotify, ['GET', `${path}?limit=2&offset=2`])

    expect(firstPage).toEqual({
      status: 200,
      body: {
        items: [{ item: { uri: 'spotify:track:b' } }, { item: { uri: 'spotify:track:a' } }],
        next: expect.stringContaining('offset=2') as unknown,
      },
    })
    expect(lastPage.body).toMatchObject({ items: [{ item: { name: 'b' } }], total: 3, next: null })
  })

  it('refuses more than 100 items at once, and a playlist that is not there', async () => {
    const fakeSpotify = smallSpotify()
    const path = await newPlaylistPath(fakeSpotify, 'Mix', uris)

    const overLimit = await send(fakeSpotify, ['GET', `${path}?limit=101`])
    const unknownPlaylist = await send(fakeSpotify, ['GET', '/playlists/mix/items'])

    expect(overLimit).toMatchObject({ status: 400, body: { error: { reason: 'over-limit' } } })
    expect(unknownPlaylist).toMatchObject({ status: 404, body: { error: { reason: 'not-found' } } })
  })

  it.each(['PUT', 'DELETE'] as const)('answers no %s on its items', async (method) => {
    const fakeSpotify = smallSpotify()
    const path = await newPlaylistPath(fakeSpotify, 'Mix', uris)

    const response = await send(fakeSpotify, [method, path], { uris: [] })

    expect(response).toMatchObject({ status: 404, body: { error: { reason: 'not-found' } } })
    expect(fakeSpotify.destinationPlaylists()[0]?.entries).toHaveLength(3)
  })

  it('makes each change once, just before the playlist with that name is first read', async () => {
    const fakeSpotify = smallSpotify()
    fakeSpotify.changeBeforeReadBack('Mix', (entries) => entries.slice(1))
    fakeSpotify.changeBeforeReadBack('Mix', (entries) => [...entries, trackEntry('new')])
    const path = await newPlaylistPath(fakeSpotify, 'Mix', uris)
    const otherPath = await newPlaylistPath(fakeSpotify, 'Other', uris)
    expect(fakeSpotify.destinationPlaylists()[0]?.entries).toHaveLength(3)

    const otherResponse = await send(fakeSpotify, ['GET', otherPath])
    const firstResponse = await send(fakeSpotify, ['GET', path])
    const secondResponse = await send(fakeSpotify, ['GET', path])

    expect(otherResponse.body).toMatchObject({ total: 3 })
    expect(firstResponse.body).toMatchObject({
      items: [{ item: { name: 'a' } }, { item: { name: 'b' } }, { item: { name: 'new' } }],
    })
    expect(secondResponse).toEqual(firstResponse)
  })

  it('keeps a change for later when only the total and the last items are read', async () => {
    const fakeSpotify = smallSpotify()
    fakeSpotify.changeBeforeReadBack('Mix', (entries) => entries.slice(1))
    const path = await newPlaylistPath(fakeSpotify, 'Mix', uris)

    const totalResponse = await send(fakeSpotify, ['GET', `${path}?offset=3&fields=total,items`])
    const readBackResponse = await send(fakeSpotify, ['GET', path])

    expect(totalResponse.body).toEqual({ total: 3, items: [] })
    expect(readBackResponse.body).toMatchObject({ total: 2 })
  })
})
