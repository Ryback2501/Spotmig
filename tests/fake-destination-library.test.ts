import { describe, expect, it } from 'vitest'

import { demoAccount } from '../src/fake/demo-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import type { HttpMethod, HttpResponse } from '../src/spotify/http-client.ts'

const SAVED_PATH = '/me/library'
const CHECKED_PATH = '/me/library/contains'

function send(
  fakeSpotify: FakeSpotify,
  [method, path]: readonly [HttpMethod, string],
  uris: readonly string[],
): Promise<HttpResponse> {
  return fakeSpotify.send({
    method,
    url: `https://api.spotify.com/v1${path}?${new URLSearchParams({ uris: uris.join(',') })}`,
    accessToken: 'fake-token-destination',
  })
}

function trackUris(count: number): readonly string[] {
  return Array.from({ length: count }, (_, number) => `spotify:track:demo${number}`)
}

describe('FakeSpotify library of DESTINATION', () => {
  it('saves items of every kind, once each, in the order they are sent', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    const uris = [
      'spotify:track:demo1',
      'spotify:album:demo2',
      'spotify:artist:demo3',
      'spotify:show:demo4',
      'spotify:show:demobook1',
      'spotify:episode:demo5',
      `spotify:playlist:${demoAccount().playlists.at(-1)?.id}`,
    ]

    const response = await send(fakeSpotify, ['PUT', SAVED_PATH], uris)
    await send(fakeSpotify, ['PUT', SAVED_PATH], uris.slice(0, 2))

    expect(response.status).toBe(200)
    expect(fakeSpotify.destinationLibraryUris()).toEqual(uris)
  })

  it('saves a track that SOURCE only has in a playlist', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    const uris = ['spotify:track:demo202']

    const response = await send(fakeSpotify, ['PUT', SAVED_PATH], uris)

    expect(response.status).toBe(200)
    expect(fakeSpotify.destinationLibraryUris()).toEqual(uris)
  })

  it('says for each URI, in order, whether it is saved', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    await send(fakeSpotify, ['PUT', SAVED_PATH], ['spotify:show:demo1', 'spotify:show:demo2'])

    const response = await send(
      fakeSpotify,
      ['GET', CHECKED_PATH],
      ['spotify:show:demo2', 'spotify:show:demo3', 'spotify:show:demo1'],
    )

    expect(response).toEqual({ status: 200, body: [true, false, true] })
  })

  it('takes 40 URIs at once, and refuses 41 without saving any', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())

    const refusedSave = await send(fakeSpotify, ['PUT', SAVED_PATH], trackUris(41))
    const refusedCheck = await send(fakeSpotify, ['GET', CHECKED_PATH], trackUris(41))

    const overLimit = { status: 400, body: { error: { reason: 'over-limit' } } }
    expect(refusedSave).toMatchObject(overLimit)
    expect(refusedCheck).toMatchObject(overLimit)
    expect(fakeSpotify.destinationLibraryUris()).toEqual([])
    expect((await send(fakeSpotify, ['PUT', SAVED_PATH], trackUris(40))).status).toBe(200)
    expect((await send(fakeSpotify, ['GET', CHECKED_PATH], trackUris(40))).status).toBe(200)
  })

  it('refuses an item it does not know, without saving the others', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    const uris = ['spotify:track:demo1', 'spotify:track:nowhere']

    const response = await send(fakeSpotify, ['PUT', SAVED_PATH], uris)

    expect(response).toMatchObject({ status: 400, body: { error: { reason: 'unknown-item' } } })
    expect(fakeSpotify.destinationLibraryUris()).toEqual([])
  })

  it('refuses every save with a chosen item, until it accepts it', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    fakeSpotify.refuseSave('spotify:track:demo2')

    const refusedResponse = await send(fakeSpotify, ['PUT', SAVED_PATH], trackUris(3))
    const otherResponse = await send(fakeSpotify, ['PUT', SAVED_PATH], trackUris(2))
    fakeSpotify.acceptRefusedItems()
    const laterResponse = await send(fakeSpotify, ['PUT', SAVED_PATH], trackUris(3))

    expect(refusedResponse).toMatchObject({
      status: 400,
      body: { error: { reason: 'refused-item' } },
    })
    expect([otherResponse.status, laterResponse.status]).toEqual([200, 200])
  })

  it('accepts a save but leaves the chosen items out', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    const uris = ['spotify:show:demo1', 'spotify:show:demo2']
    fakeSpotify.leaveUnsaved(['spotify:show:demo2'])

    const response = await send(fakeSpotify, ['PUT', SAVED_PATH], uris)

    expect(response.status).toBe(200)
    expect(fakeSpotify.destinationLibraryUris()).toEqual(['spotify:show:demo1'])
    expect((await send(fakeSpotify, ['GET', CHECKED_PATH], uris)).body).toEqual([true, false])
  })

  it('does not list a followed playlist among the playlists of DESTINATION', async () => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    const followedUri = `spotify:playlist:${demoAccount().playlists.at(-1)?.id}`

    await send(fakeSpotify, ['PUT', SAVED_PATH], [followedUri])

    const response = await send(fakeSpotify, ['GET', '/me/playlists'], [])
    expect(response.body).toMatchObject({ items: [], total: 0 })
    expect(fakeSpotify.destinationLibraryUris()).toEqual([followedUri])
  })

  it.each<[HttpMethod, string]>([
    ['DELETE', SAVED_PATH],
    ['GET', SAVED_PATH],
    ['PUT', CHECKED_PATH],
  ])('answers no %s on %s', async (method, path) => {
    const fakeSpotify = new FakeSpotify(demoAccount())
    const uris = ['spotify:track:demo1']
    await send(fakeSpotify, ['PUT', SAVED_PATH], uris)

    const response = await send(fakeSpotify, [method, path], uris)

    expect(response).toMatchObject({ status: 404, body: { error: { reason: 'not-found' } } })
    expect(fakeSpotify.destinationLibraryUris()).toEqual(uris)
  })
})
