import { describe, expect, it } from 'vitest'

import { demoAccount } from '../src/fake/demo-account.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import { demoOtherAccount } from '../src/fake/demo-other-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import type { HttpMethod, HttpResponse } from '../src/spotify/http-client.ts'
import { playlistOf, sourceWith, sourceWithLibrary, trackEntry } from './small-source.ts'

const MIX = playlistOf({
  id: 'mix',
  name: 'Mix',
  entries: [trackEntry('one'), { is_local: false, item: null }, trackEntry('three')],
})

function answerTo(method: HttpMethod, path: string): Promise<HttpResponse> {
  return new FakeSpotify(sourceWith(MIX)).send({
    method,
    url: `https://api.spotify.com/v1${path}`,
    accessToken: 'source-token',
  })
}

describe('FakeSpotify reads', () => {
  it('answers who the account is', async () => {
    expect(await answerTo('GET', '/me')).toEqual({
      status: 200,
      body: { account_id: 'source-account', id: 'source-user', display_name: 'Source' },
    })
  })

  it.each([
    ['DESTINATION', demoDestination(), 'destination', 'Demo Destination'],
    ['another demo account', demoOtherAccount(), 'other', 'Demo Other'],
  ])('answers who %s is', async (_name, { accessToken }, id, display_name) => {
    const url = 'https://api.spotify.com/v1/me'

    const response = await new FakeSpotify(demoAccount()).send({ method: 'GET', url, accessToken })

    expect(response).toEqual({
      status: 200,
      body: { account_id: `demo-${id}-account`, id, display_name },
    })
  })

  it('lists the playlists with their version, without their entries', async () => {
    const { status, body } = await answerTo('GET', '/me/playlists?limit=50&offset=0')

    expect(status).toBe(200)
    expect(body).toMatchObject({
      total: 1,
      next: null,
      items: [{ id: 'mix', name: 'Mix', snapshot_id: expect.any(String) }],
    })
    expect(body).not.toHaveProperty('items.0.entries')
  })

  it('answers one page of items and says where the next one is', async () => {
    const { body } = await answerTo('GET', '/playlists/mix/items?limit=2&offset=0')

    expect(body).toMatchObject({
      total: 3,
      next: expect.stringContaining('offset=2'),
      items: [{ item: { name: 'one' } }, { item: null }],
    })
  })

  it('answers the last page with no next one', async () => {
    const { body } = await answerTo('GET', '/playlists/mix/items?limit=2&offset=2')

    expect(body).toMatchObject({ next: null, items: [{ item: { name: 'three' } }] })
  })

  it('answers only the fields asked for, at every level', async () => {
    const path = '/playlists/mix/items?limit=2&fields=next,items(item(name,artists(name)))'

    expect((await answerTo('GET', path)).body).toEqual({
      next: expect.any(String),
      items: [{ item: { name: 'one', artists: [{ name: 'The Lanterns' }] } }, { item: null }],
    })
  })

  it('answers only the version of a playlist when that is the only field', async () => {
    expect((await answerTo('GET', '/playlists/mix?fields=snapshot_id')).body).toEqual({
      snapshot_id: expect.any(String),
    })
  })
})

describe('FakeSpotify refusals', () => {
  it.each<[HttpMethod, string]>([
    ['POST', '/users/source-user/playlists'],
    ['GET', '/playlists/mix/tracks'],
    ['POST', '/playlists/mix/tracks'],
    ['PUT', '/playlists/mix/tracks'],
    ['DELETE', '/playlists/mix/tracks'],
    ['PUT', '/me/tracks'],
    ['PUT', '/me/albums'],
    ['PUT', '/me/shows'],
    ['PUT', '/me/episodes'],
    ['PUT', '/me/audiobooks'],
    ['PUT', '/me/following'],
    ['PUT', '/playlists/mix/followers'],
  ])('refuses the removed endpoint %s %s', async (method, path) => {
    expect((await answerTo(method, path)).body).toMatchObject({
      error: { reason: 'removed-endpoint' },
    })
  })

  it.each(['/me/playlists?limit=51', '/playlists/mix/items?limit=101'])(
    'refuses a limit above the maximum in %s',
    async (path) => {
      expect(await answerTo('GET', path)).toMatchObject({
        status: 400,
        body: { error: { reason: 'over-limit' } },
      })
    },
  )

  it.each<[HttpMethod, string]>([
    ['POST', '/me/playlists'],
    ['POST', '/playlists/mix/items'],
    ['PUT', '/me/library?uris=spotify:track:one'],
    ['DELETE', '/playlists/mix/items'],
  ])('refuses %s %s with the SOURCE token', async (method, path) => {
    expect(await answerTo(method, path)).toMatchObject({
      status: 403,
      body: { error: { reason: 'source-write' } },
    })
  })

  it.each(['/unknown', '/playlists/missing', '/playlists/missing/items'])(
    'answers 404 to %s',
    async (path) => {
      expect(await answerTo('GET', path)).toMatchObject({ status: 404 })
    },
  )

  it('answers 401 to an unknown token', async () => {
    const answer = await new FakeSpotify(sourceWith(MIX)).send({
      method: 'GET',
      url: 'https://api.spotify.com/v1/me',
      accessToken: 'other-token',
    })

    expect(answer).toMatchObject({ status: 401 })
  })
})

describe('FakeSpotify library', () => {
  const artists = ['a', 'b', 'c'].map((id) => ({
    type: 'artist' as const,
    id,
    uri: `spotify:artist:${id}`,
    name: `Artist ${id}`,
    images: [],
  }))

  function answerFrom(fakeSpotify: FakeSpotify, path: string): Promise<HttpResponse> {
    return fakeSpotify.send({
      method: 'GET',
      url: `https://api.spotify.com/v1${path}`,
      accessToken: 'source-token',
    })
  }

  it('answers followed artists wrapped, and says after which one the next page starts', async () => {
    const fakeSpotify = new FakeSpotify(sourceWithLibrary({ artists }))

    const firstPage = await answerFrom(fakeSpotify, '/me/following?type=artist&limit=2')
    const secondPage = await answerFrom(fakeSpotify, '/me/following?type=artist&limit=2&after=b')

    expect(firstPage.body).toMatchObject({
      artists: {
        items: [{ id: 'a' }, { id: 'b' }],
        next: expect.stringContaining('after=b'),
        cursors: { after: 'b' },
      },
    })
    expect(secondPage.body).toMatchObject({
      artists: { items: [{ id: 'c' }], next: null, cursors: { after: null } },
    })
  })

  it('answers a saved audiobook as it is, with no date', async () => {
    const audiobook = {
      type: 'audiobook' as const,
      uri: 'spotify:show:book',
      name: 'Book',
      authors: [{ name: 'Writer' }],
      narrators: [{ name: 'Reader' }],
      images: [],
    }
    const fakeSpotify = new FakeSpotify(sourceWithLibrary({ audiobooks: [audiobook] }))

    expect((await answerFrom(fakeSpotify, '/me/audiobooks?limit=50')).body).toMatchObject({
      items: [audiobook],
      next: null,
    })
  })

  it.each([
    '/me/tracks?limit=51',
    '/me/albums?limit=51',
    '/me/shows?limit=51',
    '/me/episodes?limit=51',
    '/me/audiobooks?limit=51',
    '/me/following?type=artist&limit=51',
  ])('refuses a limit above the maximum in %s', async (path) => {
    expect(await answerFrom(new FakeSpotify(sourceWith()), path)).toMatchObject({
      status: 400,
      body: { error: { reason: 'over-limit' } },
    })
  })

  it('refuses the reads it was told to refuse, and no others', async () => {
    const fakeSpotify = new FakeSpotify(sourceWith())
    fakeSpotify.refuseReads('/me/audiobooks', 403)

    expect(await answerFrom(fakeSpotify, '/me/audiobooks?limit=50')).toMatchObject({ status: 403 })
    expect(await answerFrom(fakeSpotify, '/me/episodes?limit=50')).toMatchObject({ status: 200 })
  })
})
