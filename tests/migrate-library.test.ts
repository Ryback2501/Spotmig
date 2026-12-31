import { afterEach, describe, expect, it, vi } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { playlistOf } from './small-source.ts'

const SNAPSHOT_READ_COUNT = 20

interface LoggedRequest {
  readonly target: string
  readonly uris: readonly string[]
  readonly uriCount: string
  readonly sentAt: number
}

afterEach(() => {
  vi.restoreAllMocks()
})

async function migrateLines(...options: readonly string[]): Promise<readonly string[]> {
  return (await simulationReport(['migrate', ...options])).split('\n')
}

function loggedRequest(line: string): LoggedRequest {
  const [, sentAt = '', target = '', uris = '', uriCount = ''] =
    /^#\d+ {2}(\d+) ms {2}(\S+ [^?\s]+)(?:\?uris=(\S+))?(?: {2}(\d+ uris))? {2}200$/.exec(line) ??
    []
  return { target, uris: uris.split(','), uriCount, sentAt: Number(sentAt) }
}

async function libraryRequests(...options: readonly string[]): Promise<readonly LoggedRequest[]> {
  const lines = await migrateLines(...options, '--log-requests')
  return lines
    .filter((line) => line.startsWith('#'))
    .slice(SNAPSHOT_READ_COUNT)
    .map(loggedRequest)
}

function resultLines(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => !line.startsWith('#'))
}

describe('sim migrate of the library', () => {
  it('saves every category in batches, and checks three of them right after their save', async () => {
    const requests = await libraryRequests('--select', 'library')

    const save = 'PUT /me/library'
    const check = 'GET /me/library/contains'
    expect(requests.map(({ target, uriCount }) => `${target} ${uriCount}`)).toEqual([
      `${save} 40 uris`,
      `${save} 40 uris`,
      `${save} 39 uris`,
      `${save} 30 uris`,
      `${save} 40 uris`,
      `${save} 20 uris`,
      `${save} 2 uris`,
      `${save} 5 uris`,
      `${check} 5 uris`,
      `${save} 10 uris`,
      `${check} 10 uris`,
      `${save} 4 uris`,
      `${check} 4 uris`,
    ])
    expect(requests.every(({ uris, uriCount }) => uriCount === `${uris.length} uris`)).toBe(true)
  })

  it('saves the library only after the last playlist is copied and read back', async () => {
    const lines = await migrateLines('--select', 'albums,playlists:Focus', '--log-requests')
    const sentRequests = lines
      .filter((line) => line.startsWith('#'))
      .slice(SNAPSHOT_READ_COUNT)
      .map((line) => /(?:GET|POST|PUT) \/(?:me\/playlists|playlists|me\/library)/.exec(line)?.[0])
    expect(sentRequests).toEqual([
      'GET /me/playlists',
      'POST /me/playlists',
      'POST /playlists',
      'GET /playlists',
      'PUT /me/library',
    ])
  })

  it('goes from the oldest item to the newest, or from last to first', async () => {
    const requests = await libraryRequests('--select', 'library')

    const firstUris = requests.map(({ uris }) => uris[0])
    expect(firstUris[0]).toBe('spotify:track:demo119')
    expect(requests[2]?.uris.at(-1)).toBe('spotify:track:demo0')
    expect(firstUris[3]).toBe('spotify:album:demo29')
    expect(firstUris[4]).toBe('spotify:artist:demo59')
    expect(requests[6]?.uris).toEqual([
      'spotify:playlist:team-jams',
      'spotify:playlist:friends-mix',
    ])
    expect(requests[11]?.uris).toEqual(
      [3, 2, 1, 0].map((number) => `spotify:show:demobook${number}`),
    )
  })

  it.each([
    ['liked', 'Liked Songs: 119 saved, 1 skipped, 0 failed'],
    ['followed', 'Followed playlists: 2 saved, 0 skipped, 0 failed'],
  ])('saves %s alone, without reading the playlists of DESTINATION', async (selection, line) => {
    const lines = await migrateLines('--select', selection, '--log-requests')

    expect(resultLines(lines)).toEqual([line])
    expect(
      lines.slice(SNAPSHOT_READ_COUNT).filter((sent) => sent.includes('/me/playlists')),
    ).toEqual([])
  })

  it('neither saves nor checks an unavailable category', async () => {
    const options = ['--select', 'library', '--unavailable', 'audiobooks:403']

    const lines = await migrateLines(...options, '--log-requests')

    expect(lines.at(-1)).toBe('Audiobooks: unavailable')
    expect(lines.slice(SNAPSHOT_READ_COUNT).join('\n')).not.toContain('demobook')
    expect(lines.filter((line) => line.startsWith('#'))).toHaveLength(SNAPSHOT_READ_COUNT + 11)
  })
})

describe('sim migrate --liked-order', () => {
  it('saves one song per request at least 1.1 s apart in exact order', async () => {
    const requests = await libraryRequests('--select', 'liked', '--liked-order', 'exact')

    expect(requests).toHaveLength(119)
    expect(new Set(requests.map(({ uriCount }) => uriCount))).toEqual(new Set(['1 uris']))
    expect(requests.map(({ uris }) => uris[0])).toEqual(
      Array.from({ length: 120 }, (_, index) => 119 - index)
        .filter((number) => number !== 30)
        .map((number) => `spotify:track:demo${number}`),
    )
    const gaps = requests
      .slice(1)
      .map(({ sentAt }, index) => sentAt - (requests[index]?.sentAt ?? Infinity))
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1100)
  })

  it('keeps the usual gap for every other request', async () => {
    const requests = await libraryRequests('--select', 'albums,artists', '--liked-order', 'exact')

    expect(requests.map(({ uriCount }) => uriCount)).toEqual(['30 uris', '40 uris', '20 uris'])
    expect((requests[2]?.sentAt ?? 0) - (requests[0]?.sentAt ?? 0)).toBe(200)
  })

  it('saves in batches when fast is asked for', async () => {
    const requests = await libraryRequests('--select', 'liked', '--liked-order', 'fast')

    expect(requests.map(({ uriCount }) => uriCount)).toEqual(['40 uris', '40 uris', '39 uris'])
  })
})

describe('sim migrate --not-in-destination', () => {
  it('lists the first items of the category as failed', async () => {
    const lines = await migrateLines('--select', 'library', '--not-in-destination', 'episodes:2')

    expect(lines.slice(5)).toEqual([
      'Episodes: 8 saved, 0 skipped, 2 failed',
      '    position 0 not-available-in-destination-country: Episode 1: Midnight Highway - -',
      '    position 1 not-available-in-destination-country: Episode 2: Golden River - -',
      'Audiobooks: 4 saved, 0 skipped, 0 failed',
    ])
  })

  it('accepts every item of a category that only the second job saves', async () => {
    const lines = await migrateLines(
      ...['--select', 'liked', '--then-select', 'audiobooks'],
      ...['--not-in-destination', 'audiobooks:4'],
    )

    expect(lines[1]).toBe('Audiobooks: 0 saved, 0 skipped, 4 failed')
    expect(lines[2]).toMatch(
      /^ {4}position 0 not-available-in-destination-country: .+ - Iris Calloway$/,
    )
    expect(lines).toHaveLength(6)
  })

  it.each([
    [['--not-in-destination', 'albums:1'], /--not-in-destination.*"albums:1"/],
    [['--not-in-destination', 'episodes:0'], /--not-in-destination.*"episodes:0"/],
    [['--not-in-destination', 'episodes:x'], /--not-in-destination.*"episodes:x"/],
    [['--not-in-destination', 'episodes'], /--not-in-destination.*"episodes"/],
    [['--not-in-destination', 'episodes:11'], /--not-in-destination.*10.*episodes.*11/],
    [['--select', 'liked', '--not-in-destination', 'episodes:2'], /--not-in-destination.*episodes/],
    [
      ['--unavailable', 'audiobooks:403', '--not-in-destination', 'audiobooks:1'],
      /--not-in-destination.*audiobooks/,
    ],
    [['--liked-order', 'newest'], /--liked-order.*"newest"/],
  ])('refuses %j, and writes nothing', async (options, message) => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(migrateLines(...options)).rejects.toThrow(message)

    expect(new Set(send.mock.calls.map(([{ method }]) => method))).not.toContain('POST')
    expect(new Set(send.mock.calls.map(([{ method }]) => method))).not.toContain('PUT')
  })
})

describe('sim migrate --then-select with categories', () => {
  it('saves only what the first job did not', async () => {
    const options = ['--select', 'liked', '--then-select', 'liked,albums']

    const requests = await libraryRequests(...options)

    expect(requests.map(({ uriCount }) => uriCount)).toEqual([
      '40 uris',
      '40 uris',
      '39 uris',
      '30 uris',
    ])
    expect(await migrateLines(...options)).toEqual([
      'Liked Songs: 119 saved, 1 skipped, 0 failed',
      'Albums: 30 saved, 0 skipped, 0 failed',
    ])
  })

  it('says there is nothing to migrate when only an unavailable category is left', async () => {
    const options = ['--select', 'audiobooks', '--then-select', 'audiobooks']

    expect(await migrateLines(...options, '--unavailable', 'audiobooks:404')).toEqual([
      'Audiobooks: unavailable',
      'Nothing to migrate',
    ])
  })
})

describe('sim migrate --show-destination library', () => {
  it('counts what each category has in DESTINATION', async () => {
    const lines = await migrateLines('--select', 'library', '--show-destination', 'library')

    expect(lines.slice(7)).toEqual([
      'Liked Songs: 119',
      'Albums: 30',
      'Artists: 60',
      'Followed playlists: 2',
      'Podcasts: 5',
      'Episodes: 10',
      'Audiobooks: 4',
    ])
  })

  it('means the library even when a playlist has that name', async () => {
    const libraryPlaylist = playlistOf({ name: 'library' })
    vi.spyOn(FakeSpotify.prototype, 'destinationPlaylists').mockReturnValue([libraryPlaylist])

    const lines = await migrateLines('--select', 'albums', '--show-destination', 'library')

    expect(lines.slice(1, 3)).toEqual(['Liked Songs: 0', 'Albums: 30'])
  })

  it('shows zeros, leaves out what was not saved, and logs no request for it', async () => {
    const options = ['--select', 'podcasts', '--not-in-destination', 'podcasts:2', '--log-requests']

    const lines = await migrateLines(...options, '--show-destination', 'library')

    expect(lines.filter((line) => line.startsWith('#'))).toHaveLength(SNAPSHOT_READ_COUNT + 2)
    expect(lines.slice(-7)).toEqual([
      'Liked Songs: 0',
      'Albums: 0',
      'Artists: 0',
      'Followed playlists: 0',
      'Podcasts: 3',
      'Episodes: 0',
      'Audiobooks: 0',
    ])
  })
})
