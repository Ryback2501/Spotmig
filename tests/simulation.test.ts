import { describe, expect, it } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { demoAccount } from '../src/fake/demo-account.ts'

const ROAD_TRIP = 'Road trip'

function linesWith(text: string, report: string): readonly string[] {
  return report.split('\n').filter((line) => line.includes(text))
}

describe('sim snapshot', () => {
  it('lists the playlists and the categories of the demo library', async () => {
    expect(await simulationReport(['snapshot'])).toBe(
      [
        'SOURCE playlists: 3 owned, 2 followed',
        '- Road trip: 250 entries, 248 migratable, 2 skipped',
        '    position 120: local-file',
        '    position 200: unavailable',
        '- Short list: 5 entries, 5 migratable, 0 skipped',
        '- Focus: 12 entries, 12 migratable, 0 skipped',
        "- Friends' mix: to follow",
        '- Team jams: to follow',
        '- Liked Songs: 120 entries, 119 migratable, 1 skipped',
        '    position 30: unavailable',
        '- Albums: 30 entries, 30 migratable, 0 skipped',
        '- Artists: 60 entries, 60 migratable, 0 skipped',
        '- Followed playlists: 2 entries, 2 migratable, 0 skipped',
        '- Podcasts: 5 entries, 5 migratable, 0 skipped',
        '- Episodes: 10 entries, 10 migratable, 0 skipped',
        '- Audiobooks: 4 entries, 4 migratable, 0 skipped',
      ].join('\n'),
    )
  })

  it('shows every entry of one playlist in order', async () => {
    const report = await simulationReport(['snapshot', '--show', ROAD_TRIP])

    const entryLines = report.split('\n').filter((line) => /^ *\d+ {2}/.test(line))
    const positions = entryLines.map((line) => Number.parseInt(line, 10))
    expect(positions).toEqual(Array.from({ length: 250 }, (_, index) => index))
    expect(entryLines[0]).toMatch(/^ {2}0 {2}track {4}\S.* - \S/)
    expect(entryLines[120]).toMatch(/track .*\[local-file\]$/)
    expect(entryLines[200]).toMatch(/^200 {2}\(unavailable item\) \[unavailable\]$/)
    expect(entryLines[249]).toMatch(/^249 {2}episode {2}\S.* - -$/)
  })

  it('shows the duplicated track at positions 10, 11 and 180', async () => {
    const report = await simulationReport(['snapshot', '--show', ROAD_TRIP])

    const duplicatedTrack = /^ 10 {2}(.*)$/m.exec(report)?.[1] ?? 'no entry at position 10'
    expect(linesWith(duplicatedTrack, report).map((line) => line.slice(0, 3))).toEqual([
      ' 10',
      ' 11',
      '180',
    ])
  })

  it('refuses to show a playlist that is not there', async () => {
    await expect(simulationReport(['snapshot', '--show', 'Nope'])).rejects.toThrow(/Nope/)
  })
})

describe('sim snapshot --log-requests', () => {
  it('logs each request once, in order, with its simulated time', async () => {
    const report = await simulationReport(['snapshot', '--log-requests'])

    const requests = linesWith('GET ', report).map((line) => line.replace(/\?.*/, '').trim())
    expect(requests).toEqual([
      '#1  0 ms  GET /me (SOURCE)  200',
      '#2  100 ms  GET /me (DESTINATION)  200',
      '#3  200 ms  GET /me/playlists',
      '#4  300 ms  GET /playlists/road-trip/items',
      '#5  400 ms  GET /playlists/road-trip/items',
      '#6  500 ms  GET /playlists/road-trip/items',
      '#7  600 ms  GET /playlists/road-trip',
      '#8  700 ms  GET /playlists/short-list/items',
      '#9  800 ms  GET /playlists/short-list',
      '#10  900 ms  GET /playlists/focus/items',
      '#11  1000 ms  GET /playlists/focus',
      '#12  1100 ms  GET /me/tracks',
      '#13  1200 ms  GET /me/tracks',
      '#14  1300 ms  GET /me/tracks',
      '#15  1400 ms  GET /me/albums',
      '#16  1500 ms  GET /me/following',
      '#17  1600 ms  GET /me/following',
      '#18  1700 ms  GET /me/shows',
      '#19  1800 ms  GET /me/episodes',
      '#20  1900 ms  GET /me/audiobooks',
    ])
  })

  it('logs the query of each request, never with a market', async () => {
    const report = await simulationReport(['snapshot', '--log-requests'])

    const itemRequests = linesWith('/items?', report)
    expect(linesWith('/me/playlists?', report)[0]).toContain('limit=50')
    expect(itemRequests).toHaveLength(5)
    expect(itemRequests.filter((line) => line.includes('limit=100'))).toHaveLength(5)
    expect(
      itemRequests.filter((line) => line.includes('additional_types=track,episode')),
    ).toHaveLength(5)
    expect(itemRequests.filter((line) => line.includes('fields='))).toHaveLength(5)
    expect(linesWith('?fields=snapshot_id  200', report)).toHaveLength(3)
    expect(report).not.toContain('market')
  })
})

describe('sim snapshot --log-requests of the categories', () => {
  it('reads artists by cursor, and every other category by offset', async () => {
    const report = await simulationReport(['snapshot', '--log-requests'])

    const queries = report
      .split('\n')
      .slice(11, 20)
      .map((line) => line.replace(/^.*GET /, ''))
    expect(queries).toEqual([
      '/me/tracks?limit=50&offset=0  200',
      '/me/tracks?limit=50&offset=50  200',
      '/me/tracks?limit=50&offset=100  200',
      '/me/albums?limit=50&offset=0  200',
      '/me/following?type=artist&limit=50  200',
      `/me/following?type=artist&limit=50&after=${demoAccount().library.artists[49]?.id}  200`,
      '/me/shows?limit=50&offset=0  200',
      '/me/episodes?limit=50&offset=0  200',
      '/me/audiobooks?limit=50&offset=0  200',
    ])
  })
})

describe('sim snapshot --unavailable', () => {
  it.each([
    ['audiobooks:403', '- Audiobooks: unavailable'],
    ['audiobooks:404', '- Audiobooks: unavailable'],
    ['podcasts:403', '- Podcasts: unavailable'],
    ['episodes:404', '- Episodes: unavailable'],
  ])('shows only that category as unavailable for %s', async (unavailable, unavailableLine) => {
    const plainLines = (await simulationReport(['snapshot'])).split('\n')
    const categoryName = unavailableLine.replace('unavailable', '')

    const report = await simulationReport(['snapshot', '--unavailable', unavailable])

    expect(report.split('\n')).toEqual(
      plainLines.map((line) => (line.startsWith(categoryName) ? unavailableLine : line)),
    )
  })

  it.each(['albums:403', 'audiobooks:500', 'audiobooks', 'audiobooks:403:404'])(
    'refuses %s',
    async (unavailable) => {
      await expect(simulationReport(['snapshot', '--unavailable', unavailable])).rejects.toThrow(
        /--unavailable needs/,
      )
    },
  )
})

describe('sim snapshot --change-during-read', () => {
  const changing = ['snapshot', '--change-during-read', ROAD_TRIP]

  it('reads the playlist twice and reports the same as a plain run', async () => {
    const report = await simulationReport([...changing, '--log-requests'])

    expect(linesWith('/road-trip/items', report)).toHaveLength(6)
    expect(await simulationReport(changing)).toBe(await simulationReport(['snapshot']))
  })

  it('skips the playlist when it changes during all 3 reads', async () => {
    const report = await simulationReport([...changing, '--changes', '5', '--log-requests'])

    expect(linesWith('/road-trip/items', report)).toHaveLength(9)
    expect(report).toContain('- Road trip: skipped (source-changing)')
    expect(report).toContain('- Short list: 5 entries, 5 migratable, 0 skipped')
    expect(report).toContain('- Focus: 12 entries, 12 migratable, 0 skipped')
  })

  it('refuses to change a playlist that is not there', async () => {
    await expect(simulationReport(['snapshot', '--change-during-read', 'Nope'])).rejects.toThrow(
      /Nope/,
    )
  })
})

describe('sim snapshot --interrupt-at', () => {
  it('continues with a fresh engine, without asking for stored pages again', async () => {
    const report = await simulationReport(['snapshot', '--interrupt-at', '4', '--log-requests'])

    const lines = report.split('\n')
    const interruption = lines.indexOf('Interrupted after request 4: a fresh engine continues')
    expect(lines[interruption - 1]).toMatch(/^#4 .*offset=0/)
    expect(lines[interruption + 1]).toMatch(/^#5 .*offset=100/)
    expect(linesWith('GET ', report)).toHaveLength(20)
  })

  it('ends with the same snapshot as a plain run', async () => {
    const show = ['snapshot', '--show', ROAD_TRIP]

    const report = await simulationReport([...show, '--interrupt-at', '4'])

    expect(report).toBe(
      `Interrupted after request 4: a fresh engine continues\n${await simulationReport(show)}`,
    )
  })

  it.each(['0', '04', 'four', '1.5'])('refuses %s as a request number', async (requestNumber) => {
    await expect(simulationReport(['snapshot', '--interrupt-at', requestNumber])).rejects.toThrow(
      /--interrupt-at/,
    )
  })
})

describe('sim forbidden', () => {
  it('prints each attempt with its refusal', async () => {
    expect(await simulationReport(['forbidden'])).toBe(
      [
        'POST /me/playlists with the SOURCE client: refused before sending',
        'POST /me/playlists sent directly: source-write',
        'POST /users/source/playlists: removed-endpoint',
        'GET /playlists/road-trip/tracks: removed-endpoint',
        'POST /playlists/road-trip/tracks: removed-endpoint',
        'PUT /playlists/road-trip/tracks: removed-endpoint',
        'DELETE /playlists/road-trip/tracks: removed-endpoint',
        'PUT /me/tracks: removed-endpoint',
        'PUT /me/albums: removed-endpoint',
        'PUT /me/shows: removed-endpoint',
        'PUT /me/episodes: removed-endpoint',
        'PUT /me/audiobooks: removed-endpoint',
        'PUT /me/following: removed-endpoint',
        'PUT /playlists/road-trip/followers: removed-endpoint',
        'GET /playlists/road-trip/items?limit=101: over-limit',
      ].join('\n'),
    )
  })
})

describe('sim', () => {
  it.each([[[]], [['unknown']]])('names its commands when called with %j', async (commandLine) => {
    await expect(simulationReport(commandLine)).rejects.toThrow(/snapshot.*forbidden/)
  })
})
