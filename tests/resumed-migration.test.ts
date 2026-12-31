import { afterEach, describe, expect, it, vi } from 'vitest'

import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import { linesOf, type LoggedRequest, loggedRequests, printedLines } from './printed-lines.ts'

const PLAYLISTS = ['migrate', '--select', 'playlists']
const LIBRARY = ['migrate', '--select', 'library']
const SHOW_SHORT_LIST = ['--show-destination', 'Short list']
const PLAYLIST_LINES = [
  'Focus: 12 entries copied, 0 skipped',
  'Focus: 12 / 12 match',
  'Short list: 5 entries copied, 0 skipped',
  'Short list: 5 / 5 match',
  'Road trip: 248 entries copied, 2 skipped',
  'Road trip: 248 / 248 match',
]

afterEach(() => {
  vi.restoreAllMocks()
})

function shownCopies(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => /^[^:]+: \d+ entries$/.test(line))
}

function creationsOf(playlistName: string, lines: readonly string[]): readonly string[] {
  return lines.filter(
    (line) => line.includes('POST /me/playlists') && line.includes(`"name":"${playlistName}"`),
  )
}

function requestsTo(target: string, lines: readonly string[]): readonly LoggedRequest[] {
  return loggedRequests(lines).filter((request) => request.target === target)
}

function additions(lines: readonly string[]): readonly LoggedRequest[] {
  return loggedRequests(lines).filter(({ target }) => /^POST .*\/items$/.test(target))
}

describe('sim migrate with an uncertain creation', () => {
  it('adopts the empty playlist that the lost creation made', async () => {
    const options = ['--lose-response-at', 'create:2', ...SHOW_SHORT_LIST, '--log-requests']

    const lines = await linesOf(...PLAYLISTS, ...options)

    expect(creationsOf('Short list', lines)).toHaveLength(1)
    expect(printedLines(lines)).toEqual(await linesOf(...PLAYLISTS, ...SHOW_SHORT_LIST))
    expect(shownCopies(lines)).toEqual(['Short list: 5 entries'])
  })

  it('creates the playlist when it finds none', async () => {
    const options = ['--fail-before-apply-at', 'create:2', ...SHOW_SHORT_LIST, '--log-requests']

    const lines = await linesOf(...PLAYLISTS, ...options)

    expect(creationsOf('Short list', lines)).toHaveLength(2)
    expect(printedLines(lines)).toEqual(await linesOf(...PLAYLISTS, ...SHOW_SHORT_LIST))
    expect(shownCopies(lines)).toEqual(['Short list: 5 entries'])
  })

  it('does not adopt an empty playlist that was there before', async () => {
    const options = ['--destination-has', 'Short list', '--lose-response-at', 'create:2']

    const lines = await linesOf(...PLAYLISTS, ...options, ...SHOW_SHORT_LIST)

    expect(lines.slice(0, 6)).toEqual(PLAYLIST_LINES)
    expect(shownCopies(lines)).toEqual(['Short list: 0 entries', 'Short list: 5 entries'])
  })
})

describe('sim migrate with an uncertain save', () => {
  it('sends the save again, and saves the same library', async () => {
    const options = ['--lose-response-at', 'save:2', '--log-requests']

    const lines = await linesOf(...LIBRARY, ...options, '--show-destination', 'library')

    const saves = requestsTo('PUT /me/library', lines)
    expect(saves.slice(1, 3).map(({ outcome }) => outcome)).toEqual(['network error', '200'])
    expect(saves[1]?.number).toBe(saves[2]?.number)
    expect(printedLines(lines)).toEqual(await linesOf(...LIBRARY, '--show-destination', 'library'))
  })
})

describe('sim migrate with 5 uncertain attempts', () => {
  it.each([
    ['save:1', LIBRARY, 'PUT /me/library'],
    ['create:2', PLAYLISTS, 'POST /me/playlists'],
  ])('pauses at %s, always with the same number', async (selector, command, target) => {
    const options = ['--inject', `network:${selector}`, '--times', '5', '--log-requests']

    const lines = await linesOf(...command, ...options)

    const failedWrites = requestsTo(target, lines).filter(
      ({ outcome }) => outcome === 'network error',
    )
    expect(failedWrites).toHaveLength(5)
    expect(new Set(failedWrites.map(({ number }) => number)).size).toBe(1)
    expect(loggedRequests(lines).at(-1)).toEqual(failedWrites[4])
    expect(lines.at(-1)).toBe('State: paused-connection')
  })

  it('counts the attempts again when the job resumes', async () => {
    const options = ['--inject', 'network:create:2', '--times', '9', '--resume-after', '60']

    expect(await linesOf(...PLAYLISTS, ...options)).toEqual([
      'State: paused-connection',
      ...PLAYLIST_LINES,
    ])
  })
})

describe('sim interrupt-everywhere', { timeout: 30_000 }, () => {
  it('compares every run with the uninterrupted one', async () => {
    expect(await linesOf('interrupt-everywhere')).toEqual([
      '47 requests × 2 modes: all 94 runs equal the uninterrupted run',
    ])
  })

  it('prints the request, the mode and the first difference of a run that differs', async () => {
    vi.spyOn(MemoryMigrationStorage.prototype, 'hasStartedPlaylistCreation').mockResolvedValue(
      false,
    )

    expect(await linesOf('interrupt-everywhere')).toEqual([
      expect.stringMatching(/^Request 22, applied without a response: expected .*, found .*$/),
      expect.stringMatching(/^Request 25, applied without a response: expected .*, found .*$/),
      expect.stringMatching(/^Request 28, applied without a response: expected .*, found .*$/),
      '47 requests × 2 modes: 3 of 94 runs differ from the uninterrupted run',
    ])
  })
})

describe('sim migrate --pause-at', () => {
  it('finishes the current request, and sends no other', async () => {
    const lines = await linesOf('migrate', '--pause-at', 'add:2', '--log-requests')

    expect(additions(lines).map(({ outcome }) => outcome)).toEqual(['201', '201'])
    expect(loggedRequests(lines).at(-1)).toEqual(additions(lines)[1])
    expect(lines.at(-1)).toBe('State: paused')
  })

  it.each(['1', '5', 'create:2', 'add:2', 'save:3'])(
    'continues to the same end after a pause at %s with --then-resume',
    async (selector) => {
      const lines = await linesOf('migrate', '--pause-at', selector, '--then-resume')

      expect(lines).toEqual(['State: paused', ...(await linesOf('migrate'))])
    },
  )

  it('sends no request twice when it continues after a save', async () => {
    const options = ['--pause-at', 'save:2', '--then-resume', '--log-requests']

    const lines = await linesOf(...LIBRARY, ...options)

    const uninterruptedLines = await linesOf(...LIBRARY, '--log-requests')
    expect(loggedRequests(lines)).toHaveLength(loggedRequests(uninterruptedLines).length)
  })

  it.each([
    ['the last request of the snapshot', 20, ['--pause-at', '20']],
    [
      'the last request of the first job',
      23,
      ['--select', 'liked', '--then-select', 'albums', '--pause-at', 'save:3'],
    ],
  ])('stops the job after %s', async (_name, requestCount, options) => {
    const lines = await linesOf('migrate', ...options, '--log-requests')

    expect(loggedRequests(lines)).toHaveLength(requestCount)
    expect(lines.at(-1)).toBe('State: paused')
  })

  it('finds an add to a playlist it had adopted by its name', async () => {
    const options = ['--lose-response-at', 'create:2', '--pause-at', 'add:"Short list":1']

    const lines = await linesOf(...PLAYLISTS, ...options, '--log-requests')

    expect(additions(lines)).toHaveLength(2)
    expect(lines.at(-1)).toBe('State: paused')
  })

  it('does not resume it with --resume-after', async () => {
    const lines = await linesOf('migrate', '--pause-at', 'add:2', '--resume-after', '60')

    expect(lines.at(-1)).toBe('State: paused')
  })

  it('stops during a wait too', async () => {
    const waitOptions = ['--rate-limit-at', 'add:2', '--retry-after', '600']

    const lines = await linesOf('migrate', ...waitOptions, '--pause-at', 'add:2', '--log-requests')

    expect(additions(lines).map(({ outcome }) => outcome)).toEqual(['201', '429'])
    expect(lines.at(-1)).toBe('State: paused')
  })

  it('does not resume a job that an error paused', async () => {
    const pauseOptions = ['--quota-at', 'add:1', '--pause-at', 'add:2', '--then-resume']

    expect((await linesOf('migrate', ...pauseOptions)).at(-1)).toBe('State: quota-exhausted')
  })
})

describe('sim migrate --resume-after', () => {
  const QUOTA = ['--quota-at', 'add:3', '--retry-after', '3600']

  it('continues a job with an exhausted quota at the time Spotify gave', async () => {
    const options = [...QUOTA, '--resume-after', '3600', '--show-destination', 'Road trip']

    const lines = await linesOf(...PLAYLISTS, ...options)

    expect(lines[0]).toMatch(/^State: quota-exhausted, not before \d+ ms$/)
    expect(lines.slice(1, 7)).toEqual(PLAYLIST_LINES)
    expect(shownCopies(lines)).toEqual(['Road trip: 248 entries'])
  })

  it('is refused before that time, and sends nothing more', async () => {
    const options = [...QUOTA, '--resume-after', '60', '--log-requests']

    const lines = await linesOf(...PLAYLISTS, ...options)

    expect(loggedRequests(lines).at(-1)).toEqual(additions(lines)[2])
    expect(lines.at(-1)).toMatch(/^Resume refused: not before \d+ ms$/)
  })

  it.each([
    ['quota-exhausted', ['--quota-at', 'save:2']],
    ['paused-rate-limit', ['--rate-limit-at', 'save:2', '--times', '5']],
    ['paused-connection', ['--inject', '503:save:2', '--times', '5']],
    ['paused-forbidden (DESTINATION)', ['--inject', '403:save:2']],
    ['paused-error (400)', ['--inject', '400:33']],
  ])('continues a job in the state %s', async (state, options) => {
    const lines = await linesOf(...LIBRARY, ...options, '--resume-after', '60')

    expect(lines).toEqual([`State: ${state}`, ...(await linesOf(...LIBRARY))])
  })

  it('does not answer a choice', async () => {
    const options = ['--add-to-destination', 'Focus', '--resume-after', '60']

    const lines = await linesOf(...PLAYLISTS, ...options)

    expect(lines.filter((line) => line.startsWith('State:'))).toEqual([
      'State: waiting-for-choice (Focus)',
    ])
  })
})

describe('sim migrate --resume-as', () => {
  const REFUSED =
    'Resume refused: DESTINATION is demo-other-account, but this job started with demo-destination-account'

  it.each([
    ['a pause', ['--quota-at', 'add:3', '--resume-after', '60'], 'State: quota-exhausted'],
    [
      'an interruption',
      ['--interrupt-at', 'add:3'],
      'Interrupted after request add:3: a fresh engine continues',
    ],
    ['a pause by the user', ['--pause-at', 'add:3', '--then-resume'], 'State: paused'],
  ])('is refused after %s, and the right account continues', async (_name, options, firstLine) => {
    const lines = await linesOf(
      ...PLAYLISTS,
      ...options,
      ...['--resume-as', 'destination:other', '--log-requests'],
    )

    expect(printedLines(lines)).toEqual([firstLine, REFUSED, ...PLAYLIST_LINES])
    const refusedAt = lines.indexOf(REFUSED)
    expect(lines[refusedAt - 1]).toMatch(/GET \/me \(DESTINATION\)/)
  })
})

describe('sim migrate --suspend-at', () => {
  it('finds what the suspended add did, and goes on to the end', async () => {
    const lines = await linesOf('migrate', '--suspend-at', 'add:2', '--log-requests')

    const requests = loggedRequests(lines)
    const suspendedIndex = requests.findIndex(({ outcome }) => outcome === 'network error')
    expect(requests[suspendedIndex + 1]).toMatchObject({ total: 5, outcome: '200' })
    expect(additions(lines)).toHaveLength(5)
    expect(printedLines(lines)).toEqual(await linesOf('migrate'))
  })

  it('stays paused after that read when the user had paused', async () => {
    const options = ['--pause-at', 'add:2', '--suspend-at', 'add:2', '--log-requests']

    const lines = await linesOf('migrate', ...options)

    expect(loggedRequests(lines).at(-1)).toMatchObject({ total: 5 })
    expect(additions(lines)).toHaveLength(2)
    expect(lines.at(-1)).toBe('State: paused')
  })

  it('continues that paused job without adding the batch again', async () => {
    const options = ['--pause-at', 'add:2', '--suspend-at', 'add:2', '--then-resume']

    expect(await linesOf('migrate', ...options)).toEqual([
      'State: paused',
      ...(await linesOf('migrate')),
    ])
  })
})

describe('sim migrate with a wrong option to continue', () => {
  it.each([
    [['--pause-at', 'paste:1'], /--pause-at.*"paste:1"/],
    [['--suspend-at', 'add'], /--suspend-at.*"add"/],
    [['--suspend-at', 'add:1', '--quota-at', 'add:2'], /only one of.*--suspend-at/],
    [['--then-resume'], /--then-resume needs --pause-at/],
    [['--resume-after', 'soon'], /--resume-after.*"soon"/],
    [
      ['--resume-as', 'source:other'],
      /--resume-as needs --interrupt-at, --resume-after or --then-resume/,
    ],
    [['--interrupt-at', 'add:1', '--resume-as', 'me'], /--resume-as needs .*, not "me"/],
  ])('refuses %j, and sends nothing', async (options, message) => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(linesOf('migrate', ...options)).rejects.toThrow(message)

    expect(send).not.toHaveBeenCalled()
  })
})
