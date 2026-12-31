import { describe, expect, it } from 'vitest'

import { linesOf, type LoggedRequest, loggedRequests, printedLines } from './printed-lines.ts'

const ROAD_TRIP = ['migrate', '--select', 'playlists:"Road trip"']
const REFUSE_57 = ['--reject-item', 'Road trip:57']
const RETRY = ['--then-retry-failed', '--accept-on-retry']
const SHOW_ROAD_TRIP = ['--show-destination', 'Road trip']
const REFUSED_LINES = [
  'Road trip: 247 entries copied, 2 skipped, 1 failed',
  '    position 57 rejected-by-spotify (400): Hollow Carnival - Marla Voss',
  'Road trip: 247 match, 0 same track (different regional version), 0 differences, 1 gap at position 57',
]
const COMPLETE_LINES = ['Road trip: 248 entries copied, 2 skipped', 'Road trip: 248 / 248 match']
const LIKED = ['migrate', '--select', 'liked']

function additions(lines: readonly string[]): readonly LoggedRequest[] {
  return loggedRequests(lines).filter(({ target }) => /^POST .*\/items$/.test(target))
}

function additionSizes(lines: readonly string[]): readonly number[] {
  return lines
    .filter((line) => /POST \/playlists\/[^/]+\/items/.test(line))
    .map((line) => Number(/ {2}(\d+) uris/.exec(line)?.[1]))
}

function insertions(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => line.includes('"position":'))
}

function shownItems(lines: readonly string[]): readonly string[] {
  return lines
    .filter((line) => /^ *\d+ {2}(?:track|episode) /.test(line))
    .map((line) => line.replace(/^ *\d+ {2}/, ''))
}

describe('sim migrate --reject-item in a playlist', () => {
  it('sends halves until the item is alone, and copies every other entry in order', async () => {
    const lines = await linesOf(...ROAD_TRIP, ...REFUSE_57, ...SHOW_ROAD_TRIP, '--log-requests')

    const completeItems = shownItems(await linesOf(...ROAD_TRIP, ...SHOW_ROAD_TRIP))
    expect(additionSizes(lines)).toEqual([
      100, 50, 50, 25, 13, 7, 6, 3, 2, 1, 1, 1, 3, 12, 25, 100, 48,
    ])
    expect(additions(lines).filter(({ outcome }) => outcome === '400')).toHaveLength(8)
    expect(printedLines(lines).slice(0, 4)).toEqual([...REFUSED_LINES, 'Road trip: 247 entries'])
    expect(shownItems(lines)).toEqual(completeItems.toSpliced(57, 1))
  })

  it('names every gap of an item that is there several times', async () => {
    const lines = await linesOf(...ROAD_TRIP, '--reject-item', 'Road trip:10')

    expect(lines[0]).toBe('Road trip: 245 entries copied, 2 skipped, 3 failed')
    expect(lines[4]).toMatch(/, 0 differences, 3 gaps at positions 10, 11, 180$/)
  })

  it('refuses the item in that playlist only', async () => {
    const lines = await linesOf('migrate', '--select', 'playlists', '--reject-item', 'Focus:1')

    expect(lines).toContain('Focus: 11 entries copied, 0 skipped, 1 failed')
    expect(lines).toContain('Short list: 5 / 5 match')
    expect(lines).toContain('Road trip: 248 / 248 match')
  })

  it('finds out what an uncertain half did', async () => {
    const options = [...REFUSE_57, '--lose-response-at', 'add:2', ...SHOW_ROAD_TRIP]

    const lines = await linesOf(...ROAD_TRIP, ...options)

    expect(lines).toEqual(await linesOf(...ROAD_TRIP, ...REFUSE_57, ...SHOW_ROAD_TRIP))
  })

  it.each(['add:3', 'add:8', 'add:10', 'add:11'])(
    'ends the same when it is interrupted after %s',
    async (selector) => {
      const options = [...REFUSE_57, '--interrupt-at', selector, ...SHOW_ROAD_TRIP]

      const [firstLine, ...laterLines] = await linesOf(...ROAD_TRIP, ...options)

      expect(firstLine).toMatch(/^Interrupted after request add:/)
      expect(laterLines).toEqual(await linesOf(...ROAD_TRIP, ...REFUSE_57, ...SHOW_ROAD_TRIP))
    },
  )
})

describe('sim migrate --then-retry-failed in a playlist', () => {
  it('inserts the entry at its position, and compares the copy again', async () => {
    const options = [...REFUSE_57, ...RETRY, ...SHOW_ROAD_TRIP, '--log-requests']

    const lines = await linesOf(...ROAD_TRIP, ...options)

    const completeLines = await linesOf(...ROAD_TRIP, ...SHOW_ROAD_TRIP)
    expect(insertions(lines)).toHaveLength(1)
    expect(insertions(lines)[0]).toMatch(/"uris":\["spotify:track:demo57"\],"position":57\}/)
    expect(printedLines(lines)).toEqual([...REFUSED_LINES, ...completeLines])
    expect(completeLines.slice(0, 2)).toEqual(COMPLETE_LINES)
  })

  it('puts every one of several entries back', async () => {
    const options = ['--reject-item', 'Road trip:10', ...RETRY, ...SHOW_ROAD_TRIP]

    const lines = await linesOf(...ROAD_TRIP, ...options)

    expect(shownItems(lines)).toEqual(shownItems(await linesOf(...ROAD_TRIP, ...SHOW_ROAD_TRIP)))
  })

  it('prints the same figures again when the item is still refused', async () => {
    const lines = await linesOf(...ROAD_TRIP, ...REFUSE_57, '--then-retry-failed')

    expect(lines).toEqual([...REFUSED_LINES, ...REFUSED_LINES])
  })

  it.each([
    ['loses the response', ['--lose-response-at', 'retry:1'], 1],
    ['fails before it is applied', ['--fail-before-apply-at', 'retry:1'], 2],
  ])('has the entry once when the insertion %s', async (_problem, uncertainty, sentCount) => {
    const options = [...REFUSE_57, ...RETRY, ...uncertainty, ...SHOW_ROAD_TRIP, '--log-requests']

    const lines = await linesOf(...ROAD_TRIP, ...options)

    expect(insertions(lines)).toHaveLength(sentCount)
    expect(printedLines(lines).slice(3)).toEqual(await linesOf(...ROAD_TRIP, ...SHOW_ROAD_TRIP))
  })

  it('continues the retry after an interruption', async () => {
    const options = [...REFUSE_57, ...RETRY, '--interrupt-at', 'retry:1', ...SHOW_ROAD_TRIP]

    const lines = await linesOf(...ROAD_TRIP, ...options)

    expect(lines[3]).toBe('Interrupted after request retry:1: a fresh engine continues')
    expect(lines.slice(4)).toEqual(await linesOf(...ROAD_TRIP, ...SHOW_ROAD_TRIP))
  })

  it('says that a copy was edited during the retry', async () => {
    const options = [
      ...['--interrupt-at', 'retry:1', '--edit-destination', 'Road trip'],
      ...['--on-edited', 'skip'],
    ]

    const lines = await linesOf(...ROAD_TRIP, ...REFUSE_57, ...RETRY, ...options)

    expect(lines.at(-1)).toBe('Road trip: edited-in-destination (expected 248, found 249)')
  })
})

describe('sim migrate --reject-item in the library', () => {
  it('saves every other song', async () => {
    const lines = await linesOf(...LIKED, '--reject-item', 'liked:10')

    expect(lines).toEqual([
      'Liked Songs: 118 saved, 1 skipped, 1 failed',
      '    position 10 rejected-by-spotify (400): Restless Compass - Los Faroles',
    ])
  })

  it('saves the song in the retry', async () => {
    const lines = await linesOf(...LIKED, '--reject-item', 'liked:10', ...RETRY)

    expect(lines.at(-1)).toBe('Liked Songs: 119 saved, 1 skipped, 0 failed')
    expect(lines).toHaveLength(3)
  })

  it('counts a write of the retry apart from the same write before it', async () => {
    const options = ['--reject-item', 'liked:10', ...RETRY, '--lose-response-at', 'retry:1']

    const lines = await linesOf(...LIKED, ...options, '--log-requests')

    const saves = loggedRequests(lines).filter(({ target }) => target === 'PUT /me/library')
    const [lostSave, laterSave] = saves.slice(-2)
    expect([lostSave?.outcome, laterSave?.outcome]).toEqual(['network error', '200'])
    expect(lostSave?.number).toBe(laterSave?.number)
    expect(lostSave?.number).toBeGreaterThan(saves.at(-3)?.number ?? Infinity)
  })

  it('refuses the song only when the category is saved, and not in a playlist', async () => {
    const lines = await linesOf('migrate', '--reject-item', 'liked:1')

    expect(lines).toContain('Liked Songs: 118 saved, 1 skipped, 1 failed')
    expect(lines).toContain('Focus: 12 / 12 match')
  })

  it('checks a podcast again in the retry', async () => {
    const options = ['--reject-item', 'podcasts:2', ...RETRY, '--log-requests']

    const lines = await linesOf('migrate', '--select', 'podcasts', ...options)

    const [save, check] = loggedRequests(lines).slice(-2)
    expect(save?.target).toBe('PUT /me/library')
    expect(check?.target).toBe('GET /me/library/contains')
    expect(lines.at(-1)).toBe('Podcasts: 5 saved, 0 skipped, 0 failed')
  })

  it('does not split a batch that was forbidden', async () => {
    const lines = await linesOf(...LIKED, '--inject', '403:save:1', '--log-requests')

    expect(loggedRequests(lines).at(-1)).toMatchObject({
      target: 'PUT /me/library',
      outcome: '403',
    })
    expect(loggedRequests(lines).filter(({ target }) => target === 'PUT /me/library')).toHaveLength(
      1,
    )
    expect(lines.at(-1)).toBe('State: paused-forbidden (DESTINATION)')
  })
})

describe('sim migrate retry options', () => {
  it('says when nothing failed', async () => {
    const lines = await linesOf(...LIKED, '--then-retry-failed')

    expect(lines).toEqual(['Liked Songs: 119 saved, 1 skipped, 0 failed', 'Nothing to retry'])
  })

  it('retries nothing when the job did not finish', async () => {
    const options = ['--reject-item', 'liked:10', '--inject', '403:save:2', ...RETRY]

    const lines = await linesOf(...LIKED, ...options)

    expect(lines).toEqual(['State: paused-forbidden (DESTINATION)'])
  })

  it.each([
    [['--reject-item', 'liked'], /--reject-item needs .*"liked"/],
    [['--reject-item', 'Nothing:3'], /--reject-item.*"Nothing"/],
    [['--reject-item', 'albums:3'], /--reject-item.*albums/],
    [['--reject-item', 'liked:30'], /--reject-item.*position 30/],
    [['--reject-item', 'liked:500'], /--reject-item.*position 500/],
    [['--accept-on-retry', '--then-retry-failed'], /--accept-on-retry needs --reject-item/],
    [
      ['--accept-on-retry', '--reject-item', 'liked:1'],
      /--accept-on-retry needs .*--then-retry-failed/,
    ],
  ])('refuses %j', async (options, message) => {
    await expect(linesOf(...LIKED, ...options)).rejects.toThrow(message)
  })
})
