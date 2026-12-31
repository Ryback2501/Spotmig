import { afterEach, describe, expect, it, vi } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'

const FOCUS_COPIED = 'Focus: 12 entries copied, 0 skipped'
const FOCUS_MATCHES = 'Focus: 12 / 12 match'
const SHORT_LIST_COPIED = 'Short list: 5 entries copied, 0 skipped'
const SHORT_LIST_MATCHES = 'Short list: 5 / 5 match'
const ROAD_TRIP_COPIED = 'Road trip: 248 entries copied, 2 skipped'
const ROAD_TRIP_MATCHES = 'Road trip: 248 / 248 match'
const LIKED_SONGS_SAVED = 'Liked Songs: 119 saved, 1 skipped, 0 failed'
const ALBUMS_SAVED = 'Albums: 30 saved, 0 skipped, 0 failed'
const LIBRARY_SAVED = [
  LIKED_SONGS_SAVED,
  ALBUMS_SAVED,
  'Artists: 60 saved, 0 skipped, 0 failed',
  'Followed playlists: 2 saved, 0 skipped, 0 failed',
  'Podcasts: 5 saved, 0 skipped, 0 failed',
  'Episodes: 10 saved, 0 skipped, 0 failed',
  'Audiobooks: 4 saved, 0 skipped, 0 failed',
]

afterEach(() => {
  vi.restoreAllMocks()
})

async function migrateLines(...options: readonly string[]): Promise<readonly string[]> {
  return (await simulationReport(['migrate', ...options])).split('\n')
}

function requestsIn(lines: readonly string[]): readonly string[] {
  return lines
    .filter((line) => line.startsWith('#'))
    .map((line) => line.replace(/^#\d+ {2}\d+ ms {2}/, ''))
}

function sentBody(request: string | undefined): unknown {
  return JSON.parse(/\{.*\}/.exec(request ?? '')?.[0] ?? 'null')
}

describe('sim migrate', () => {
  it('copies and verifies the owned playlists from last to first, and nothing else', async () => {
    const copiedLines = [
      FOCUS_COPIED,
      FOCUS_MATCHES,
      SHORT_LIST_COPIED,
      SHORT_LIST_MATCHES,
      ROAD_TRIP_COPIED,
      ROAD_TRIP_MATCHES,
    ]

    expect(await migrateLines('--select', 'playlists')).toEqual(copiedLines)
    expect(await migrateLines()).toEqual([...copiedLines, ...LIBRARY_SAVED])
  })

  it('says there is nothing to migrate for none, and does not read DESTINATION', async () => {
    const lines = await migrateLines('--select', 'none', '--log-requests')

    expect(requestsIn(lines)).toHaveLength(20)
    expect(lines.slice(20)).toEqual(['Nothing to migrate'])
  })

  it('does not create a playlist that keeps changing', async () => {
    const changingOptions = ['--change-during-read', 'Short list', '--changes', '5']

    expect(await migrateLines('--select', 'playlists', ...changingOptions)).toEqual([
      FOCUS_COPIED,
      FOCUS_MATCHES,
      'Short list: skipped (source-changing)',
      ROAD_TRIP_COPIED,
      ROAD_TRIP_MATCHES,
    ])
  })

  it('copies the playlists when a category is unavailable', async () => {
    const options = ['--select', 'playlists', '--unavailable', 'audiobooks:403']

    expect(await migrateLines(...options)).toEqual([
      FOCUS_COPIED,
      FOCUS_MATCHES,
      SHORT_LIST_COPIED,
      SHORT_LIST_MATCHES,
      ROAD_TRIP_COPIED,
      ROAD_TRIP_MATCHES,
    ])
  })

  it('refuses a wrong selection, and is named among the commands', async () => {
    await expect(migrateLines('--select', 'songs')).rejects.toThrow(/"songs"/)
    await expect(simulationReport([])).rejects.toThrow(/\bmigrate\b/)
  })
})

describe('sim migrate --show-destination', () => {
  it('shows the copy with the entries of SOURCE in order, without the skipped ones', async () => {
    const sourceReport = await simulationReport(['snapshot', '--show', 'Road trip'])
    const sourceEntries = sourceReport
      .split('\n')
      .slice(1)
      .filter((line) => !line.endsWith(']'))
      .map((line) => line.slice(5))

    const lines = await migrateLines('--select', 'playlists', '--show-destination', 'Road trip')

    const copiedEntries = lines.slice(7)
    expect(lines[6]).toBe('Road trip: 248 entries')
    expect(copiedEntries.map((line) => line.slice(5))).toEqual(sourceEntries)
    expect(copiedEntries.map((line) => Number.parseInt(line, 10))).toEqual(
      Array.from({ length: 248 }, (_, position) => position),
    )
    expect(sourceEntries.filter((entry) => entry === sourceEntries[10])).toHaveLength(3)
    expect(copiedEntries.at(-1)).toMatch(/^247 {2}episode {2}Songs for the Open Road - -$/)
  })

  it('refuses a name DESTINATION does not have', async () => {
    const options = ['--select', 'playlists:Focus', '--show-destination', 'Short list']

    await expect(migrateLines(...options)).rejects.toThrow(/DESTINATION.*"Short list"/)
  })

  it('logs no request for it', async () => {
    const lines = await migrateLines(
      ...['--select', 'playlists', '--log-requests', '--show-destination', 'Focus'],
    )

    expect(requestsIn(lines)).toHaveLength(34)
  })
})

describe('sim migrate --log-requests', () => {
  it('reads each copy back right after its last add', async () => {
    const requests = requestsIn(await migrateLines('--select', 'playlists', '--log-requests'))

    const snapshotReport = await simulationReport(['snapshot', '--log-requests'])
    expect(requests.slice(0, 20)).toEqual(requestsIn(snapshotReport.split('\n')))
    expect(
      requests.slice(20).map((request) =>
        request
          .replace(/\{.*\}/, '{}')
          .replace(/playlists\/[^/]+\/items/, 'playlists/<id>/items')
          .replace(/\?limit=100&offset=(\d+)&\S+/, ' from $1'),
      ),
    ).toEqual([
      'GET /me/playlists?limit=50&offset=0  200',
      'POST /me/playlists  {}  201',
      'POST /playlists/<id>/items  12 uris  {}  201',
      'GET /playlists/<id>/items from 0  200',
      'POST /me/playlists  {}  201',
      'POST /playlists/<id>/items  5 uris  {}  201',
      'GET /playlists/<id>/items from 0  200',
      'POST /me/playlists  {}  201',
      'POST /playlists/<id>/items  100 uris  {}  201',
      'POST /playlists/<id>/items  100 uris  {}  201',
      'POST /playlists/<id>/items  48 uris  {}  201',
      'GET /playlists/<id>/items from 0  200',
      'GET /playlists/<id>/items from 100  200',
      'GET /playlists/<id>/items from 200  200',
    ])
  })

  it('logs the details each playlist is created with', async () => {
    const requests = requestsIn(await migrateLines('--select', 'playlists', '--log-requests'))

    const creations = requests.filter((request) => request.startsWith('POST /me/playlists'))
    expect(creations.map(sentBody)).toEqual([
      { name: 'Focus', public: false, collaborative: true, description: 'Rock & roll' },
      { name: 'Short list', public: true, collaborative: false },
      {
        name: 'Road trip',
        public: true,
        collaborative: false,
        description: 'Everything we sang on the way',
      },
    ])
  })
})

describe('sim migrate --then-select', () => {
  const laterRunOptions = ['--select', 'playlists:Short list', '--then-select', 'playlists']

  it('copies only what the first job did not, and reads DESTINATION once', async () => {
    const lines = await migrateLines(...laterRunOptions, '--log-requests')

    expect(lines.filter((line) => !line.startsWith('#'))).toEqual([
      SHORT_LIST_COPIED,
      SHORT_LIST_MATCHES,
      FOCUS_COPIED,
      FOCUS_MATCHES,
      ROAD_TRIP_COPIED,
      ROAD_TRIP_MATCHES,
    ])
    expect(requestsIn(lines).filter((line) => line.startsWith('GET /me/playlists'))).toHaveLength(2)
    expect(lines.indexOf(SHORT_LIST_COPIED)).toBe(24)
  })

  it('leaves exactly one copy of the playlist both jobs select', async () => {
    const lines = await migrateLines(...laterRunOptions, '--show-destination', 'Short list')

    expect(lines.filter((line) => line === 'Short list: 5 entries')).toHaveLength(1)
    expect(lines).toHaveLength(12)
  })

  it('says there is nothing to migrate when the first job did it all', async () => {
    const lines = await migrateLines(
      '--select',
      'playlists:Focus',
      '--then-select',
      'playlists:Focus',
    )

    expect(lines).toEqual([FOCUS_COPIED, FOCUS_MATCHES, 'Nothing to migrate'])
  })

  it('refuses a wrong later selection before anything is copied', async () => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(
      migrateLines('--select', 'playlists', '--then-select', 'songs', '--log-requests'),
    ).rejects.toThrow(/"songs"/)

    expect(send).toHaveBeenCalledTimes(20)
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'POST' }))
  })
})

describe('sim migrate with a changed copy', () => {
  it('counts regional versions apart from the matches', async () => {
    const lines = await migrateLines('--select', 'playlists', '--regional', 'Road trip:3')

    expect(lines.slice(4)).toEqual([
      ROAD_TRIP_COPIED,
      'Road trip: 245 match, 3 same track (different regional version), 0 differences',
    ])
  })

  it.each([
    [10, 'Restless Compass - Los Faroles'],
    [201, 'Hollow Harbour - Kite Season'],
  ])('reports a difference at position %i of SOURCE', async (position, expectedTrack) => {
    const lines = await migrateLines(
      ...['--select', 'playlists', '--corrupt-destination', `Road trip:${position}`],
    )

    const [counts, difference = '', ...otherLines] = lines.slice(5)
    const start = `    position ${position} differs-in-destination: expected ${expectedTrack}, found `
    expect(counts).toBe(
      'Road trip: 247 match, 0 same track (different regional version), 1 difference',
    )
    expect(difference.slice(0, start.length)).toBe(start)
    expect(difference.slice(start.length)).toMatch(/^\S.* - \S.*$/)
    expect(difference.slice(start.length)).not.toBe(expectedTrack)
    expect(otherLines).toEqual([])
  })

  it('says a copy was edited, goes on with the next playlist, and waits for a choice', async () => {
    const lines = await migrateLines(
      ...['--select', 'playlists', '--add-to-destination', 'Short list'],
    )

    expect(lines).toEqual([
      FOCUS_COPIED,
      FOCUS_MATCHES,
      SHORT_LIST_COPIED,
      'Short list: edited-in-destination (expected 5, found 6)',
      ROAD_TRIP_COPIED,
      ROAD_TRIP_MATCHES,
      'State: waiting-for-choice (Short list)',
    ])
  })

  it('takes the three options together, for playlists of either job', async () => {
    const lines = await migrateLines(
      ...['--select', 'playlists:Focus', '--then-select', 'playlists'],
      ...['--regional', 'Focus:12', '--corrupt-destination', 'Road trip:0'],
      ...['--add-to-destination', 'Short list'],
    )

    expect(lines.filter((line) => /edited|same track/.test(line))).toEqual([
      'Focus: 0 match, 12 same track (different regional version), 0 differences',
      'Short list: edited-in-destination (expected 5, found 6)',
      'Road trip: 247 match, 0 same track (different regional version), 1 difference',
    ])
  })

  it.each([
    ['--regional', 'Nope:1', /--regional.*"Nope"/],
    ['--corrupt-destination', 'Nope:1', /--corrupt-destination.*"Nope"/],
    ['--add-to-destination', 'Nope', /--add-to-destination.*"Nope"/],
    ['--add-to-destination', 'Team jams', /--add-to-destination.*"Team jams"/],
    ['--corrupt-destination', 'Road trip:120', /--corrupt-destination.*120.*"Road trip"/],
    ['--corrupt-destination', 'Road trip:250', /--corrupt-destination.*250.*"Road trip"/],
    ['--regional', 'Road trip:248', /--regional.*247.*"Road trip".*248/],
    ['--regional', 'Road trip:0', /--regional.*"Road trip:0"/],
    ['--regional', 'Road trip', /--regional.*"Road trip"/],
    ['--corrupt-destination', 'Road trip:x', /--corrupt-destination.*"Road trip:x"/],
  ])('refuses %s "%s", and copies nothing', async (option, value, message) => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(migrateLines(option, value)).rejects.toThrow(message)

    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'POST' }))
  })

  it('refuses a playlist that is not copied because it keeps changing', async () => {
    const changingOptions = ['--change-during-read', 'Short list', '--changes', '5']
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(
      migrateLines(...changingOptions, '--add-to-destination', 'Short list'),
    ).rejects.toThrow(/--add-to-destination.*"Short list"/)

    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'POST' }))
  })
})
