import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'

const SNAPSHOT_REQUEST_COUNT = 19

interface LoggedRequest {
  readonly number: number
  readonly sentAt: number
  readonly target: string
  readonly outcome: string
}

afterEach(() => {
  vi.restoreAllMocks()
})

async function linesOf(...commandLine: readonly string[]): Promise<readonly string[]> {
  return (await simulationReport(commandLine)).split('\n')
}

function loggedRequests(lines: readonly string[]): readonly LoggedRequest[] {
  return lines
    .filter((line) => line.startsWith('#'))
    .map((line) => {
      const [, number, sentAt, target = '', outcome = ''] =
        /^#(\d+) {2}(\d+) ms {2}(\S+ [^?\s]+).* {2}(\d{3}|network error)$/.exec(line) ?? []
      return { number: Number(number), sentAt: Number(sentAt), target, outcome }
    })
}

function printedLines(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => !line.startsWith('#'))
}

function sentTimes(lines: readonly string[], requestNumber: number): readonly number[] {
  return loggedRequests(lines)
    .filter(({ number }) => number === requestNumber)
    .map(({ sentAt }) => sentAt)
}

function gapsBetween(times: readonly number[]): readonly number[] {
  return times.slice(1).map((time, index) => time - (times[index] ?? NaN))
}

describe('sim snapshot --rate-limit-at', () => {
  it('sends the request again after the Retry-After, and ends like a plain run', async () => {
    const options = ['--rate-limit-at', '3', '--retry-after', '7', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(sentTimes(lines, 3)).toEqual([200, 7200])
    expect(loggedRequests(lines).map(({ outcome }) => outcome)).toEqual([
      ...['200', '200', '429'],
      ...Array<string>(17).fill('200'),
    ])
    expect(loggedRequests(lines).at(-1)?.number).toBe(SNAPSHOT_REQUEST_COUNT)
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it('waits at most 1, 2 and 4 s without a Retry-After, the same in every run', async () => {
    const options = ['--rate-limit-at', '3', '--times', '3', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    const [firstWait, secondWait, thirdWait] = gapsBetween(sentTimes(lines, 3))
    expect(sentTimes(lines, 3)).toHaveLength(4)
    expect(firstWait).toBeLessThanOrEqual(1000)
    expect(secondWait).toBeLessThanOrEqual(2000)
    expect(thirdWait).toBeLessThanOrEqual(4000)
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
    expect(await linesOf('snapshot', ...options)).toEqual(lines)
  })

  it('pauses after sending the request 5 times', async () => {
    const options = ['--rate-limit-at', '3', '--times', '5', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(loggedRequests(lines).map(({ number }) => number)).toEqual([1, 2, 3, 3, 3, 3, 3])
    expect(printedLines(lines)).toEqual(['State: paused-rate-limit'])
  })

  it('keeps the time of the 5th refusal, and refuses to resume before it', async () => {
    const options = ['--rate-limit-at', '3', '--times', '5', '--retry-after', '600']

    const lines = await linesOf('snapshot', ...options, '--log-requests')
    const resumedLines = await linesOf('snapshot', ...options, '--resume-after', '60')

    expect(sentTimes(lines, 3)).toEqual([200, 600_200, 1_200_200, 1_800_200, 2_400_200])
    expect(lines.at(-1)).toBe('State: paused-rate-limit, not before 3000200 ms')
    expect(resumedLines.at(-1)).toBe('Resume refused: not before 3000200 ms')
  })

  it('counts 5 more attempts, with the same number, after resuming', async () => {
    const options = ['--rate-limit-at', '3', '--times', '6', '--resume-after', '0']

    const lines = await linesOf('snapshot', ...options, '--log-requests')

    expect(sentTimes(lines, 3)).toHaveLength(7)
    expect(printedLines(lines)).toEqual([
      'State: paused-rate-limit',
      ...(await linesOf('snapshot')),
    ])
  })
})

describe('sim snapshot --retry-after 0', () => {
  it('sends the request again after the usual gap', async () => {
    const options = ['--rate-limit-at', '3', '--retry-after', '0', '--log-requests']

    expect(sentTimes(await linesOf('snapshot', ...options), 3)).toEqual([200, 300])
  })
})

describe('sim snapshot --interrupt-during-wait', () => {
  it('continues with a fresh engine that sends nothing before the wait ends', async () => {
    const options = ['--rate-limit-at', '3', '--retry-after', '600', '--interrupt-during-wait']

    const lines = await linesOf('snapshot', ...options, '--log-requests')

    expect(sentTimes(lines, 3)).toEqual([200, 600_200])
    expect(loggedRequests(lines)).toHaveLength(SNAPSHOT_REQUEST_COUNT + 1)
    const [interruption, ...summary] = printedLines(lines)
    expect(interruption).toMatch(/^Interrupted.*300200 ms.*: a fresh engine continues$/)
    expect(summary).toEqual(await linesOf('snapshot'))
  })

  it('changes nothing when there is no wait', async () => {
    expect(await linesOf('snapshot', '--interrupt-during-wait')).toEqual(await linesOf('snapshot'))
  })
})

describe('sim --quota-at', () => {
  it('sends nothing more, and shows no time when Spotify gives none', async () => {
    const lines = await linesOf('snapshot', '--quota-at', '3', '--log-requests')

    expect(loggedRequests(lines).map(({ outcome }) => outcome)).toEqual(['200', '200', '429'])
    expect(printedLines(lines)).toEqual(['State: quota-exhausted'])
  })

  it('pauses a plan too, without printing it', async () => {
    expect(await linesOf('plan', '--quota-at', '3')).toEqual(['State: quota-exhausted'])
  })

  it('exports nothing when the snapshot pauses', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'spotmig-'))
    const file = join(folder, 'paused.json')

    const lines = await linesOf('snapshot', '--quota-at', '3', '--export', file)

    expect(lines).toEqual(['State: quota-exhausted'])
    expect(existsSync(file)).toBe(false)
    await rm(folder, { recursive: true })
  })

  it('refuses to resume before the time Spotify gave', async () => {
    const options = ['--quota-at', '3', '--retry-after', '7200', '--resume-after', '3600']

    const lines = await linesOf('snapshot', ...options, '--log-requests')

    expect(loggedRequests(lines)).toHaveLength(3)
    expect(printedLines(lines)).toEqual([
      'State: quota-exhausted, not before 7200200 ms',
      'Resume refused: not before 7200200 ms',
    ])
  })

  it('resumes at that time, and completes the snapshot', async () => {
    const options = ['--quota-at', '3', '--retry-after', '7200', '--resume-after', '7200']

    const lines = await linesOf('snapshot', ...options, '--log-requests')

    expect(sentTimes(lines, 3)).toEqual([200, 7_200_200])
    expect(loggedRequests(lines)).toHaveLength(SNAPSHOT_REQUEST_COUNT + 1)
    expect(printedLines(lines)).toEqual([
      'State: quota-exhausted, not before 7200200 ms',
      ...(await linesOf('snapshot')),
    ])
  })

  it('has nothing to resume when the job never paused', async () => {
    expect(await linesOf('snapshot', '--resume-after', '60')).toEqual(await linesOf('snapshot'))
  })
})

describe('sim snapshot --inject', () => {
  it('sends a read again after a 503', async () => {
    const options = ['--inject', '503:3', '--times', '2', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(sentTimes(lines, 3)).toHaveLength(3)
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it('pauses when a read fails 5 times with a network error', async () => {
    const options = ['--inject', 'network:3', '--times', '5', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(loggedRequests(lines).map(({ outcome }) => outcome)).toEqual([
      ...['200', '200'],
      ...Array<string>(5).fill('network error'),
    ])
    expect(printedLines(lines)).toEqual(['State: paused-connection'])
  })

  it.each([
    ['403:1', 1, 'State: paused-forbidden (SOURCE)'],
    ['400:4', 4, 'State: paused-error (400)'],
    ['401:2', 2, 'State: paused-error (401)'],
  ])('pauses at once with %s', async (error, requestCount, state) => {
    const lines = await linesOf('snapshot', '--inject', error, '--log-requests')

    expect(loggedRequests(lines)).toHaveLength(requestCount)
    expect(printedLines(lines)).toEqual([state])
  })

  it('still marks podcasts unavailable after a 403', async () => {
    const lines = await linesOf('snapshot', '--inject', '403:17')

    expect(lines).toContain('- Podcasts: unavailable')
    expect(lines.at(-1)).toMatch(/^- Audiobooks: 4 entries/)
  })

  it.each(['99', 'add:1'])('changes nothing when no request is number %s', async (selector) => {
    expect(await linesOf('snapshot', '--inject', `503:${selector}`)).toEqual(
      await linesOf('snapshot'),
    )
  })
})

describe('sim migrate with an error', () => {
  const PLAYLISTS = ['migrate', '--select', 'playlists']
  const FINISHED_LINES = [
    'Focus: 12 entries copied, 0 skipped',
    'Focus: 12 / 12 match',
    'Short list: 5 entries copied, 0 skipped',
    'Short list: 5 / 5 match',
  ]

  function addsIn(lines: readonly string[]): readonly LoggedRequest[] {
    return loggedRequests(lines).filter(({ target }) => /^POST \/playlists\/.*items$/.test(target))
  }

  it('sends an add again after a rate limit, and every playlist matches', async () => {
    const options = ['--rate-limit-at', 'add:3', '--retry-after', '30', '--log-requests']

    const lines = await linesOf(...PLAYLISTS, ...options)

    const adds = addsIn(lines)
    expect(adds.map(({ outcome }) => outcome)).toEqual(['201', '201', '429', '201', '201', '201'])
    expect(adds[3]?.number).toBe(adds[2]?.number)
    expect((adds[3]?.sentAt ?? 0) - (adds[2]?.sentAt ?? 0)).toBe(30_000)
    expect(printedLines(lines)).toEqual(await linesOf(...PLAYLISTS))
  })

  it.each([
    ['503:add:3', 'State: paused-connection'],
    ['403:add:3', 'State: paused-forbidden (DESTINATION)'],
  ])('pauses at %s with the finished playlists printed', async (error, state) => {
    const lines = await linesOf(...PLAYLISTS, '--inject', error, '--log-requests')

    expect(addsIn(lines)).toHaveLength(3)
    expect(loggedRequests(lines).at(-1)).toEqual(addsIn(lines)[2])
    expect(printedLines(lines)).toEqual([...FINISHED_LINES, state])
  })

  it('pauses at a library save with the finished categories printed', async () => {
    const options = ['--select', 'library', '--inject', '503:save:4', '--log-requests']

    const lines = await linesOf('migrate', ...options)

    const saves = loggedRequests(lines).filter(({ target }) => target === 'PUT /me/library')
    expect(saves.map(({ outcome }) => outcome)).toEqual(['200', '200', '200', '503'])
    expect(loggedRequests(lines).at(-1)).toEqual(saves[3])
    expect(printedLines(lines)).toEqual([
      'Liked Songs: 119 saved, 1 skipped, 0 failed',
      'State: paused-connection',
    ])
  })

  it('shows DESTINATION before the state', async () => {
    const options = ['--inject', '503:add:3', '--show-destination', 'Short list']

    const lines = await linesOf(...PLAYLISTS, ...options)

    const shownLines = await linesOf(...PLAYLISTS, '--show-destination', 'Short list')
    expect(lines).toEqual([...FINISHED_LINES, ...shownLines.slice(6), 'State: paused-connection'])
  })

  it('counts the library of DESTINATION before the state', async () => {
    const options = ['--select', 'library', '--inject', '503:save:4']

    const lines = await linesOf('migrate', ...options, '--show-destination', 'library')

    expect(lines.slice(1, 4)).toEqual(['Liked Songs: 119', 'Albums: 0', 'Artists: 0'])
    expect(lines).toHaveLength(9)
    expect(lines.at(-1)).toBe('State: paused-connection')
  })

  it('shows nothing for a playlist that DESTINATION does not have yet', async () => {
    const options = ['--inject', '503:create:1', '--show-destination', 'Focus']

    expect(await linesOf(...PLAYLISTS, ...options)).toEqual(['State: paused-connection'])
  })

  it('starts no second job', async () => {
    const options = ['--select', 'liked', '--then-select', 'albums', '--quota-at', 'save:2']

    const lines = await linesOf('migrate', ...options, '--log-requests')

    expect(loggedRequests(lines)).toHaveLength(SNAPSHOT_REQUEST_COUNT + 2)
    expect(printedLines(lines)).toEqual(['State: quota-exhausted'])
  })

  it('prints only the state when it pauses during the snapshot', async () => {
    const options = ['--quota-at', '3', '--show-destination', 'library']

    expect(await linesOf('migrate', ...options)).toEqual(['State: quota-exhausted'])
  })
})

describe('sim --gap', () => {
  it.each([
    [['--gap', '500'], 500],
    [['--gap', '0'], 0],
    [[], 100],
  ])('with %j leaves the time between two requests', async (options, gap) => {
    const lines = await linesOf('snapshot', ...options, '--log-requests')

    const gaps = gapsBetween(loggedRequests(lines).map(({ sentAt }) => sentAt))
    expect(gaps).toEqual(Array(SNAPSHOT_REQUEST_COUNT - 1).fill(gap))
  })
})

describe('sim plan and migrate --gap', () => {
  it.each(['plan', 'migrate'])('leaves that time between the requests of %s', async (command) => {
    const lines = await linesOf(command, '--select', 'liked', '--gap', '500', '--log-requests')

    const gaps = gapsBetween(loggedRequests(lines).map(({ sentAt }) => sentAt))
    expect(new Set(gaps)).toEqual(new Set([500]))
  })
})

describe('sim with a wrong error option', () => {
  it.each([
    [['--inject', '200:3'], /--inject.*"200:3"/],
    [['--inject', '429:3'], /--inject.*"429:3"/],
    [['--inject', '600:3'], /--inject.*"600:3"/],
    [['--inject', 'network'], /--inject.*"network"/],
    [['--inject', '503:paste:1'], /--inject.*"503:paste:1"/],
    [['--inject', '503:add:0'], /--inject.*"503:add:0"/],
    [['--rate-limit-at', '0'], /--rate-limit-at.*"0"/],
    [['--quota-at', 'add'], /--quota-at.*"add"/],
    [['--retry-after', '5'], /--retry-after.*--rate-limit-at.*--quota-at/],
    [['--inject', '503:3', '--retry-after', '5'], /--retry-after.*--rate-limit-at.*--quota-at/],
    [['--rate-limit-at', '3', '--retry-after', '1.5'], /--retry-after.*"1.5"/],
    [['--times', '2'], /--times.*--rate-limit-at.*--inject/],
    [['--quota-at', '3', '--times', '2'], /--times.*--rate-limit-at.*--inject/],
    [['--rate-limit-at', '3', '--times', '0'], /--times.*"0"/],
    [['--quota-at', '3', '--inject', '500:4'], /--quota-at.*--inject/],
    [['--gap', 'wide'], /--gap.*"wide"/],
    [['--gap', '0500'], /--gap.*"0500"/],
    [['--resume-after', 'soon'], /--resume-after.*"soon"/],
  ])('refuses %j, and sends nothing', async (options, message) => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(linesOf('snapshot', ...options)).rejects.toThrow(message)

    expect(send).not.toHaveBeenCalled()
  })
})
