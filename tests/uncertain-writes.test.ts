import { afterEach, describe, expect, it, vi } from 'vitest'

import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { linesOf, type LoggedRequest, loggedRequests, printedLines } from './printed-lines.ts'

const ROAD_TRIP = ['migrate', '--select', 'playlists:"Road trip"']
const PLAYLISTS = ['migrate', '--select', 'playlists']
const SHOW_ROAD_TRIP = ['--show-destination', 'Road trip']
const ROAD_TRIP_LINES = ['Road trip: 248 entries copied, 2 skipped', 'Road trip: 248 / 248 match']
const FOCUS_LINES = ['Focus: 12 entries copied, 0 skipped', 'Focus: 12 / 12 match']
const SHORT_LIST_LINES = ['Short list: 5 entries copied, 0 skipped', 'Short list: 5 / 5 match']
const EDITED_ROAD_TRIP = [
  ...PLAYLISTS,
  ...['--interrupt-at', 'add:"Road trip":1', '--edit-destination', 'Road trip'],
]

afterEach(() => {
  vi.restoreAllMocks()
})

function requestsAfterCreation(lines: readonly string[]): readonly LoggedRequest[] {
  const requests = loggedRequests(lines)
  return requests.slice(requests.findIndex(({ target }) => target === 'POST /me/playlists') + 1)
}

function additionsAndTotals(lines: readonly string[]): readonly string[] {
  return requestsAfterCreation(lines)
    .filter(({ target, total }) => target.startsWith('POST') || total !== null)
    .map(({ target, outcome, total }) =>
      target.startsWith('POST') ? `add ${outcome}` : `total ${total}`,
    )
}

function uriCounts(lines: readonly string[]): readonly number[] {
  return lines.flatMap((line) => {
    const [, uriCount] = /POST \/playlists\/.* {2}(\d+) uris/.exec(line) ?? []
    return uriCount === undefined ? [] : [Number(uriCount)]
  })
}

function shownCopies(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => /^[^:]+: \d+ entries$/.test(line))
}

async function sourceEntries(playlistName: string): Promise<readonly string[]> {
  const lines = await linesOf('snapshot', '--show', playlistName)
  return lines
    .slice(1)
    .filter((line) => !line.endsWith(']'))
    .map((line) => line.slice(5))
}

function lastCopiedEntries(lines: readonly string[], entryCount: number): readonly string[] {
  const start = lines.lastIndexOf(`Road trip: ${entryCount} entries`) + 1
  return lines.slice(start, start + entryCount).map((line) => line.slice(5))
}

describe('sim migrate with an uncertain add', () => {
  it.each([
    [
      ['--lose-response-at', 'add:2'],
      ['add 201', 'add network error', 'total 200', 'add 201'],
      [100, 100, 48],
    ],
    [
      ['--fail-before-apply-at', 'add:2'],
      ['add 201', 'add network error', 'total 100', 'add 201', 'add 201'],
      [100, 100, 100, 48],
    ],
    [
      ['--partial-apply-at', 'add:2:30'],
      ['add 201', 'add network error', 'total 130', 'add 201', 'add 201'],
      [100, 100, 70, 48],
    ],
  ])('ends equal to SOURCE with %j', async (options, expectedRequests, expectedUriCounts) => {
    const lines = await linesOf(...ROAD_TRIP, ...options, ...SHOW_ROAD_TRIP, '--log-requests')

    expect(additionsAndTotals(lines)).toEqual(expectedRequests)
    expect(uriCounts(lines)).toEqual(expectedUriCounts)
    expect(printedLines(lines).slice(0, 3)).toEqual([...ROAD_TRIP_LINES, 'Road trip: 248 entries'])
    expect(lastCopiedEntries(lines, 248)).toEqual(await sourceEntries('Road trip'))
  })

  it('applies a part of the add with that request number', async () => {
    const lines = await linesOf(...ROAD_TRIP, '--partial-apply-at', '24:30', '--log-requests')

    expect(uriCounts(lines)).toEqual([100, 100, 70, 48])
    expect(printedLines(lines)).toEqual(ROAD_TRIP_LINES)
  })

  it('prints the total after the status', async () => {
    const lines = await linesOf(...ROAD_TRIP, '--fail-before-apply-at', 'add:2', '--log-requests')

    expect(lines.filter((line) => line.includes('total'))).toEqual([
      expect.stringMatching(
        /^#\d+ {2}\d+ ms {2}GET \/playlists\/.*offset=100.* {2}200 {2}total 100$/,
      ),
    ])
  })

  it('pauses after sending the same batch 5 times, always with the same number', async () => {
    const options = ['--inject', 'network:add:2', '--times', '5', '--log-requests']

    const lines = await linesOf(...ROAD_TRIP, ...options)

    const additions = loggedRequests(lines).filter(({ target }) => target.endsWith('/items'))
    const failedAdditions = additions.filter(({ outcome }) => outcome === 'network error')
    expect(failedAdditions).toHaveLength(5)
    expect(new Set(failedAdditions.map(({ number }) => number)).size).toBe(1)
    expect(loggedRequests(lines).at(-1)).toEqual(failedAdditions[4])
    expect(lines.at(-1)).toBe('State: paused-connection')
  })

  it('copies every entry when the 5th attempt succeeds', async () => {
    const options = ['--inject', 'network:add:2', '--times', '4']

    expect(await linesOf(...ROAD_TRIP, ...options)).toEqual(ROAD_TRIP_LINES)
  })

  it('treats a 503 to an add like a lost connection', async () => {
    const options = ['--inject', '503:add:2', '--log-requests']

    const lines = await linesOf(...ROAD_TRIP, ...options)

    expect(additionsAndTotals(lines).slice(1, 4)).toEqual(['add 503', 'total 100', 'add 201'])
    expect(printedLines(lines)).toEqual(ROAD_TRIP_LINES)
  })
})

describe('sim migrate --interrupt-at', () => {
  it('reads the total before it writes again, and copies every entry once', async () => {
    const options = ['--interrupt-at', 'add:"Road trip":2', '--log-requests']

    const lines = await linesOf(...ROAD_TRIP, ...options)

    expect(additionsAndTotals(lines)).toEqual(['add 201', 'add 201', 'total 200', 'add 201'])
    expect(printedLines(lines)).toEqual([
      'Interrupted after request add:"Road trip":2: a fresh engine continues',
      ...ROAD_TRIP_LINES,
    ])
  })

  it.each([
    ['an add whose response was lost', ['add:2', '--lose-response-at', 'add:2']],
    ['an add that was never applied', ['add:2', '--fail-before-apply-at', 'add:2']],
    ['an add that was applied in part', ['add:2', '--partial-apply-at', 'add:2:30']],
    ['the creation', ['create:1']],
    ['the last add', ['add:3']],
    ['a request of the snapshot', ['5']],
  ])('copies every entry once after an interruption at %s', async (_request, options) => {
    const lines = await linesOf(...ROAD_TRIP, '--interrupt-at', ...options, ...SHOW_ROAD_TRIP)

    expect(lines[0]).toMatch(/^Interrupted after request .*: a fresh engine continues$/)
    expect(lines.slice(1, 3)).toEqual(ROAD_TRIP_LINES)
    expect(shownCopies(lines)).toEqual(['Road trip: 248 entries'])
    expect(lastCopiedEntries(lines, 248)).toEqual(await sourceEntries('Road trip'))
  })

  it('goes on with the library after an interruption at a save', async () => {
    const lines = await linesOf('migrate', '--select', 'liked', '--interrupt-at', 'save:1')

    expect(lines).toEqual([
      'Interrupted after request save:1: a fresh engine continues',
      'Liked Songs: 119 saved, 1 skipped, 0 failed',
    ])
  })

  it('takes the playlist name without its quotes too', async () => {
    const options = ['--interrupt-at', 'add:Short list:1']

    expect((await linesOf(...PLAYLISTS, ...options))[0]).toMatch(/^Interrupted after.*Short list/)
  })
})

describe('sim migrate --edit-destination', () => {
  it('stops the edited playlist, copies the others, and waits for a choice', async () => {
    const lines = await linesOf(...EDITED_ROAD_TRIP)

    expect(lines.slice(1)).toEqual([
      ...FOCUS_LINES,
      ...SHORT_LIST_LINES,
      'Road trip: 100 entries copied, 2 skipped',
      'Road trip: edited-in-destination (expected 100, found 101)',
      'State: waiting-for-choice (Road trip)',
    ])
  })

  it('copies the playlists that come after the edited one', async () => {
    const options = ['--interrupt-at', 'add:"Focus":1', '--edit-destination', 'Focus']

    const lines = await linesOf(...PLAYLISTS, ...options)

    expect(lines.slice(1)).toEqual([
      'Focus: 12 entries copied, 0 skipped',
      'Focus: edited-in-destination (expected 12, found 13)',
      ...SHORT_LIST_LINES,
      ...ROAD_TRIP_LINES,
      'State: waiting-for-choice (Focus)',
    ])
  })

  it('leaves the edited playlist as it is with --on-edited skip', async () => {
    const lines = await linesOf(...EDITED_ROAD_TRIP, '--on-edited', 'skip', ...SHOW_ROAD_TRIP)

    expect(lines.slice(5, 7)).toEqual([
      'Road trip: 100 entries copied, 2 skipped, 148 failed',
      'Road trip: edited-in-destination (expected 100, found 101)',
    ])
    expect(shownCopies(lines)).toEqual(['Road trip: 101 entries'])
    expect(lines.filter((line) => line.startsWith('State:'))).toEqual([])
  })

  it('copies it again from the start with --on-edited fresh-copy', async () => {
    const options = ['--on-edited', 'fresh-copy', ...SHOW_ROAD_TRIP]

    const lines = await linesOf(...EDITED_ROAD_TRIP, ...options)

    expect(lines.slice(1, 7)).toEqual([...FOCUS_LINES, ...SHORT_LIST_LINES, ...ROAD_TRIP_LINES])
    expect(shownCopies(lines)).toEqual(['Road trip: 101 entries', 'Road trip: 248 entries'])
    expect(lastCopiedEntries(lines, 248)).toEqual(await sourceEntries('Road trip'))
    expect(lines.filter((line) => line.startsWith('State:'))).toEqual([])
  })
})

describe('sim migrate with an edit found by the verification', () => {
  const ADDED_LATER = [...PLAYLISTS, '--add-to-destination', 'Road trip', ...SHOW_ROAD_TRIP]
  const EDITED_LINE = 'Road trip: edited-in-destination (expected 248, found 249)'

  it('waits for a choice', async () => {
    const lines = await linesOf(...ADDED_LATER)

    expect(lines).toContain(EDITED_LINE)
    expect(lines.at(-1)).toBe('State: waiting-for-choice (Road trip)')
  })

  it('fails no entry with --on-edited skip', async () => {
    const lines = await linesOf(...ADDED_LATER, '--on-edited', 'skip')

    expect(lines.slice(4, 6)).toEqual([
      'Road trip: 248 entries copied, 2 skipped, 0 failed',
      EDITED_LINE,
    ])
    expect(shownCopies(lines)).toEqual(['Road trip: 249 entries'])
  })

  it('makes a second copy equal to SOURCE with --on-edited fresh-copy', async () => {
    const lines = await linesOf(...ADDED_LATER, '--on-edited', 'fresh-copy')

    expect(shownCopies(lines)).toEqual(['Road trip: 249 entries', 'Road trip: 248 entries'])
    expect(lastCopiedEntries(lines, 248)).toEqual(await sourceEntries('Road trip'))
  })

  it('applies the choice to every edited playlist, before the later job', async () => {
    const options = ['--interrupt-at', 'add:"Focus":1', '--edit-destination', 'Focus']

    const lines = await linesOf(
      ...['migrate', '--select', 'playlists:Focus,playlists:Road trip', ...options],
      ...['--add-to-destination', 'Road trip', '--on-edited', 'skip'],
      ...['--then-select', 'playlists'],
    )

    expect(lines.slice(1)).toEqual([
      'Focus: 12 entries copied, 0 skipped, 0 failed',
      'Focus: edited-in-destination (expected 12, found 13)',
      'Road trip: 248 entries copied, 2 skipped, 0 failed',
      EDITED_LINE,
      ...SHORT_LIST_LINES,
    ])
  })

  it('starts no later job while a choice is missing', async () => {
    const options = ['--add-to-destination', 'Focus', '--then-select', 'playlists']

    const lines = await linesOf('migrate', '--select', 'playlists:Focus', ...options)

    expect(lines).toEqual([
      'Focus: 12 entries copied, 0 skipped',
      'Focus: edited-in-destination (expected 12, found 13)',
      'State: waiting-for-choice (Focus)',
    ])
  })
})

describe('sim with a wrong option for an uncertain write', () => {
  it.each([
    [['--interrupt-at', 'paste:1'], /--interrupt-at.*add:"<name>":N.*"paste:1"/],
    [['--interrupt-at', 'add:"Focus":0'], /--interrupt-at.*"add:"Focus":0"/],
    [['--lose-response-at', 'add'], /--lose-response-at.*"add"/],
    [['--fail-before-apply-at', '0'], /--fail-before-apply-at.*"0"/],
    [['--partial-apply-at', 'add:2'], /--partial-apply-at.*"add:2"/],
    [['--partial-apply-at', 'add:2:0'], /--partial-apply-at.*"add:2:0"/],
    [['--partial-apply-at', 'create:1:3'], /--partial-apply-at.*"create:1:3"/],
    [['--lose-response-at', 'add:1', '--inject', '503:add:2'], /--inject.*--lose-response-at/],
    [['--on-edited', 'delete'], /--on-edited.*skip.*fresh-copy.*"delete"/],
    [['--edit-destination', 'Focus'], /--edit-destination.*--interrupt-at/],
    [['--interrupt-at', 'add:1', '--edit-destination', 'Nope'], /--edit-destination.*"Nope"/],
    [['--interrupt-at', '5', '--edit-destination', 'Focus'], /--edit-destination.*"Focus"/],
  ])('refuses %j, and writes nothing', async (options, message) => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(linesOf('migrate', ...options)).rejects.toThrow(message)

    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'POST' }))
  })
})
