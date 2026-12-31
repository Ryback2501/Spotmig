import { afterEach, describe, expect, it, vi } from 'vitest'

import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { linesOf, loggedRequests, printedLines, refreshLines, sentTimes } from './printed-lines.ts'

const ALL_TOKENS = 'access token, expiry time, refresh token'

afterEach(() => {
  vi.restoreAllMocks()
})

function outcomesOf(lines: readonly string[], requestNumber: number): readonly string[] {
  return loggedRequests(lines)
    .filter(({ number }) => number === requestNumber)
    .map(({ outcome }) => outcome)
}

describe('sim snapshot --expire-at', () => {
  it('refreshes the token after the 401, and sends the request again', async () => {
    const lines = await linesOf('snapshot', '--expire-at', '3', '--log-requests')

    expect(lines[2]).toMatch(/^#3 {2}200 ms .* 401$/)
    expect(lines[3]).toBe('refresh  200 ms  SOURCE, refresh token 1  200')
    expect(lines[4]).toMatch(/^#3 {2}300 ms .* 200$/)
    expect(refreshLines(lines)).toHaveLength(1)
    expect(loggedRequests(lines).at(-1)?.number).toBe(20)
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it('uses the same refresh token again without --rotate', async () => {
    const lines = await linesOf('snapshot', '--expire-at', '3,6', '--log-requests')

    expect(refreshLines(lines)).toEqual([
      'refresh  200 ms  SOURCE, refresh token 1  200',
      'refresh  600 ms  SOURCE, refresh token 1  200',
    ])
  })

  it('uses the new refresh token with --rotate', async () => {
    const lines = await linesOf('snapshot', '--expire-at', '3,6', '--rotate', '--log-requests')

    expect(refreshLines(lines)).toEqual([
      'refresh  200 ms  SOURCE, refresh token 1  200',
      'refresh  600 ms  SOURCE, refresh token 2  200',
    ])
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it('lets an injected error of the same request come first', async () => {
    const lines = await linesOf(
      'snapshot',
      '--expire-at',
      '3',
      '--inject',
      '503:3',
      '--log-requests',
    )

    expect(outcomesOf(lines, 3)).toEqual(['503', '401', '200'])
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it('changes nothing when no request has that number', async () => {
    const lines = await linesOf('snapshot', '--expire-at', '99,add:1', '--log-requests')

    expect(lines).toEqual(await linesOf('snapshot', '--log-requests'))
  })
})

describe('sim snapshot that waits for an hour', () => {
  it('refreshes the token before it sends again, without a 401', async () => {
    const options = ['--rate-limit-at', '3', '--retry-after', '3600', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(refreshLines(lines)).toEqual(['refresh  3600200 ms  SOURCE, refresh token 1  200'])
    expect(sentTimes(lines, 3)).toEqual([200, 3_600_200])
    expect(loggedRequests(lines).map(({ outcome }) => outcome)).not.toContain('401')
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })
})

describe('sim migrate --expire-at', () => {
  it('sends an add once more after the refresh, and every playlist matches', async () => {
    const options = ['--select', 'playlists', '--expire-at', 'add:3', '--log-requests']

    const lines = await linesOf('migrate', ...options)

    const adds = loggedRequests(lines).filter(({ target }) => /^POST .*\/items$/.test(target))
    expect(adds.map(({ outcome }) => outcome)).toEqual(['201', '201', '401', '201', '201', '201'])
    expect(adds[2]?.number).toBe(adds[3]?.number)
    expect(refreshLines(lines)).toHaveLength(1)
    expect(refreshLines(lines)[0]).toMatch(/ DESTINATION, refresh token 1 {2}200$/)
    expect(lines.filter((line) => line.endsWith(' match'))).toEqual([
      'Focus: 12 / 12 match',
      'Short list: 5 / 5 match',
      'Road trip: 248 / 248 match',
    ])
  })
})

describe('sim plan --expire-at', () => {
  it('refreshes the token, and prints the same plan', async () => {
    const lines = await linesOf('plan', '--expire-at', '3', '--log-requests')

    expect(refreshLines(lines)).toHaveLength(1)
    expect(printedLines(lines)).toEqual(await linesOf('plan'))
  })
})

describe('sim refresh-race', () => {
  it('sends one refresh for two requests at the same moment', async () => {
    expect(await linesOf('refresh-race')).toEqual([
      'refresh  3600000 ms  SOURCE, refresh token 1  200',
      'Both got the same new token',
    ])
  })
})

describe('sim with an account that has to sign in again', () => {
  it('pauses after a second 401 for the same request', async () => {
    const options = ['--inject', '401:3', '--times', '2', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(outcomesOf(lines, 3)).toEqual(['401', '401'])
    expect(lines[3]).toBe('refresh  200 ms  SOURCE, refresh token 1  200')
    expect(refreshLines(lines)).toHaveLength(1)
    expect(loggedRequests(lines).at(-1)?.number).toBe(3)
    expect(printedLines(lines)).toEqual(['State: sign-in-needed (SOURCE)'])
  })

  it('completes after one injected 401', async () => {
    const lines = await linesOf('snapshot', '--inject', '401:2', '--log-requests')

    expect(outcomesOf(lines, 2)).toEqual(['401', '200'])
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it('deletes the tokens of SOURCE when its refresh is refused', async () => {
    const options = ['--invalid-grant', 'source', '--dump-tokens', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(loggedRequests(lines).map(({ outcome }) => outcome)).toEqual(['200', '200', '401'])
    expect(lines.slice(3)).toEqual([
      'refresh  200 ms  SOURCE, refresh token 1  400 invalid_grant',
      'Tokens of SOURCE: none',
      `Tokens of DESTINATION: ${ALL_TOKENS}`,
      'State: sign-in-needed (SOURCE)',
    ])
  })

  it('sends nothing when it resumes without tokens', async () => {
    const options = ['--invalid-grant', 'source', '--resume-after', '0', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(loggedRequests(lines)).toHaveLength(3)
    expect(refreshLines(lines)).toHaveLength(1)
    expect(printedLines(lines)).toEqual([
      'State: sign-in-needed (SOURCE)',
      'State: sign-in-needed (SOURCE)',
    ])
  })

  it('pauses migrate at the first save of DESTINATION', async () => {
    const options = ['--select', 'liked', '--invalid-grant', 'destination', '--log-requests']

    const lines = await linesOf('migrate', ...options)

    expect(loggedRequests(lines)).toHaveLength(21)
    expect(loggedRequests(lines).at(-1)).toMatchObject({
      target: 'PUT /me/library',
      outcome: '401',
    })
    expect(lines.slice(21)).toEqual([
      'refresh  2000 ms  DESTINATION, refresh token 1  400 invalid_grant',
      'State: sign-in-needed (DESTINATION)',
    ])
  })
})

describe('sim snapshot --refresh-error', () => {
  it('sends the refresh again after a 503', async () => {
    const options = ['--expire-at', '3', '--refresh-error', '503:2', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(refreshLines(lines).map((line) => line.split('  ').at(-1))).toEqual([
      '503',
      '503',
      '200',
    ])
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it.each([
    ['network:5', Array<string>(5).fill('network error'), 'State: paused-connection'],
    ['503:5', Array<string>(5).fill('503'), 'State: paused-connection'],
    ['400:1', ['400'], 'State: paused-error (400)'],
    ['403:1', ['403'], 'State: paused-error (403)'],
  ])('pauses with %s, and keeps the tokens', async (refreshError, outcomes, state) => {
    const options = ['--expire-at', '3', '--refresh-error', refreshError, '--dump-tokens']

    const lines = await linesOf('snapshot', ...options, '--log-requests')

    expect(refreshLines(lines).map((line) => line.split('  ').at(-1))).toEqual(outcomes)
    expect(outcomesOf(lines, 3)).toEqual(['401'])
    expect(printedLines(lines)).toEqual([
      `Tokens of SOURCE: ${ALL_TOKENS}`,
      `Tokens of DESTINATION: ${ALL_TOKENS}`,
      state,
    ])
  })

  it('changes nothing when no token is renewed', async () => {
    expect(await linesOf('snapshot', '--refresh-error', '503:2')).toEqual(await linesOf('snapshot'))
  })
})

describe('sim --dump-tokens', () => {
  it.each(['snapshot', 'plan', 'migrate'])(
    'prints which tokens each account has as the last lines of %s',
    async (command) => {
      const lines = await linesOf(command, '--dump-tokens')

      expect(lines.slice(0, -2)).toEqual(await linesOf(command))
      expect(lines.slice(-2)).toEqual([
        `Tokens of SOURCE: ${ALL_TOKENS}`,
        `Tokens of DESTINATION: ${ALL_TOKENS}`,
      ])
    },
  )

  it('never prints a token', async () => {
    const options = ['--expire-at', '3', '--rotate', '--log-requests', '--dump-tokens']

    const lines = await linesOf('snapshot', ...options)

    expect(refreshLines(lines)).toHaveLength(1)
    expect(lines.join('\n')).not.toContain('fake-token-')
  })
})

describe('sim with a wrong token option', () => {
  it.each([
    [['--expire-at', '0'], /--expire-at.*"0"/],
    [['--expire-at', '3,'], /--expire-at.*""/],
    [['--expire-at', '3,paste:1'], /--expire-at.*"paste:1"/],
    [['--invalid-grant', 'both'], /--invalid-grant.*"both"/],
    [['--refresh-error', '200:1'], /--refresh-error.*"200:1"/],
    [['--refresh-error', '429:1'], /--refresh-error.*"429:1"/],
    [['--refresh-error', '503'], /--refresh-error.*"503"/],
    [['--refresh-error', '503:0'], /--refresh-error.*"503:0"/],
  ])('refuses %j, and sends nothing', async (options, message) => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(linesOf('snapshot', ...options)).rejects.toThrow(message)

    expect(send).not.toHaveBeenCalled()
  })
})
