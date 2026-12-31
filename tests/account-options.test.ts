import { afterEach, describe, expect, it, vi } from 'vitest'

import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { linesOf, loggedRequests, printedLines } from './printed-lines.ts'

const SNAPSHOT_REQUEST_COUNT = 20
const SOURCE_READ = 'GET /me (SOURCE)'
const DESTINATION_READ = 'GET /me (DESTINATION)'
const JOB_REFUSED = 'Job refused: SOURCE and DESTINATION are the same account (demo-source-account)'
const RESUME_REFUSED_BY_ROLE = {
  source:
    'Resume refused: SOURCE is demo-other-account, but this job started with demo-source-account',
  destination:
    'Resume refused: DESTINATION is demo-other-account, but this job started with demo-destination-account',
}

afterEach(() => {
  vi.restoreAllMocks()
})

function accountReads(lines: readonly string[]): readonly string[] {
  return lines.flatMap((line) => /GET \/me(?: \(\w+\))?(?= {2})/.exec(line) ?? [])
}

function pageReads(lines: readonly string[]): readonly string[] {
  return lines
    .filter((line) => line.startsWith('#') && accountReads([line]).length === 0)
    .map((line) => line.replace(/^#\d+ {2}\d+ ms {2}/, ''))
}

describe('sim with two accounts', () => {
  it.each(['snapshot', 'plan', 'migrate'])(
    'reads SOURCE and then DESTINATION before anything else in %s',
    async (command) => {
      const lines = await linesOf(command, '--log-requests')

      expect(lines.slice(0, 2)).toEqual([
        '#1  0 ms  GET /me (SOURCE)  200',
        '#2  100 ms  GET /me (DESTINATION)  200',
      ])
      expect(accountReads(lines)).toHaveLength(2)
    },
  )

  it('takes the snapshot with 20 requests', async () => {
    const lines = await linesOf('snapshot', '--log-requests')

    expect(loggedRequests(lines)).toHaveLength(SNAPSHOT_REQUEST_COUNT)
    expect(printedLines(lines)).toEqual(await linesOf('snapshot'))
  })

  it('does not read them again after a refresh', async () => {
    const lines = await linesOf('snapshot', '--expire-at', '5', '--log-requests')

    expect(accountReads(lines)).toEqual([SOURCE_READ, DESTINATION_READ])
  })

  it('pauses when Spotify refuses DESTINATION', async () => {
    const lines = await linesOf('snapshot', '--inject', '403:2', '--log-requests')

    expect(loggedRequests(lines)).toHaveLength(2)
    expect(printedLines(lines)).toEqual(['State: paused-forbidden (DESTINATION)'])
  })
})

describe('sim --same-account', () => {
  it.each(['snapshot', 'plan', 'migrate'])(
    'refuses the job of %s after the two reads',
    async (command) => {
      const lines = await linesOf(command, '--same-account', '--log-requests')

      expect(accountReads(lines)).toEqual([SOURCE_READ, DESTINATION_READ])
      expect(loggedRequests(lines)).toHaveLength(2)
      expect(printedLines(lines)).toEqual([JOB_REFUSED])
    },
  )

  it('prints the refusal after the tokens', async () => {
    const lines = await linesOf('snapshot', '--same-account', '--dump-tokens')

    expect(lines).toHaveLength(3)
    expect(lines.at(-1)).toBe(JOB_REFUSED)
  })
})

describe('sim snapshot --interrupt-at with two accounts', () => {
  it('does not read them again with the same tokens', async () => {
    const lines = await linesOf('snapshot', '--interrupt-at', '4', '--log-requests')

    expect(accountReads(lines)).toEqual([SOURCE_READ, DESTINATION_READ])
    expect(loggedRequests(lines)).toHaveLength(SNAPSHOT_REQUEST_COUNT)
  })

  it('does not read them again when a token was refreshed before the interruption', async () => {
    const options = ['--expire-at', '5', '--interrupt-at', '7', '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(printedLines(lines)[0]).toMatch(/^Interrupted after request 7/)
    expect(accountReads(lines)).toEqual([SOURCE_READ, DESTINATION_READ])
  })

  it.each([1, 2, 3])('interrupts after request %i of the run', async (requestNumber) => {
    const options = ['--interrupt-at', String(requestNumber), '--log-requests']

    const lines = await linesOf('snapshot', ...options)

    expect(lines[requestNumber]).toBe(
      `Interrupted after request ${requestNumber}: a fresh engine continues`,
    )
    expect(loggedRequests(lines)).toHaveLength(SNAPSHOT_REQUEST_COUNT)
    expect(printedLines(lines).slice(1)).toEqual(await linesOf('snapshot'))
  })
})

describe('sim snapshot --resume-as', () => {
  it.each([
    ['source', SOURCE_READ],
    ['destination', DESTINATION_READ],
  ] as const)(
    'refuses another %s after an interruption, and then continues with the right one',
    async (roleName, accountRead) => {
      const options = ['--interrupt-at', '4', '--resume-as', `${roleName}:other`, '--log-requests']

      const lines = await linesOf('snapshot', ...options)

      const refusal = lines.indexOf(RESUME_REFUSED_BY_ROLE[roleName])
      expect(accountReads(lines.slice(4, refusal))).toEqual([accountRead])
      expect(loggedRequests(lines.slice(4, refusal))).toHaveLength(1)
      expect(accountReads(lines.slice(refusal))).toEqual([accountRead])
      const pages = pageReads(lines)
      expect(new Set(pages).size).toBe(pages.length)
      expect(printedLines(lines).slice(2)).toEqual(await linesOf('snapshot'))
    },
  )

  it('refuses another account after a pause, and then completes the snapshot', async () => {
    const options = ['--quota-at', '4', '--resume-after', '60', '--resume-as', 'source:other']

    const lines = await linesOf('snapshot', ...options, '--log-requests')

    expect(printedLines(lines)).toEqual([
      'State: quota-exhausted',
      RESUME_REFUSED_BY_ROLE.source,
      ...(await linesOf('snapshot')),
    ])
  })

  it('refuses another account after an interruption during a wait', async () => {
    const waitOptions = ['--rate-limit-at', '4', '--retry-after', '600', '--interrupt-during-wait']

    const lines = await linesOf('snapshot', ...waitOptions, '--resume-as', 'destination:other')

    expect(lines[1]).toBe(RESUME_REFUSED_BY_ROLE.destination)
    expect(lines.slice(2)).toEqual(await linesOf('snapshot'))
  })

  it('is refused for the time first, without a request', async () => {
    const pauseOptions = ['--quota-at', '4', '--retry-after', '7200', '--resume-after', '60']

    const lines = await linesOf(
      'snapshot',
      ...pauseOptions,
      ...['--resume-as', 'source:other', '--log-requests'],
    )

    expect(loggedRequests(lines)).toHaveLength(4)
    expect(lines.at(-1)).toBe('Resume refused: not before 7200300 ms')
  })
})

describe('sim with a wrong account option', () => {
  const INTERRUPT_OPTIONS = ['--interrupt-at', '4']

  it.each([
    [
      ['--resume-as', 'destination:other'],
      /--resume-as needs --interrupt-at, --interrupt-during-wait or --resume-after/,
    ],
    [[...INTERRUPT_OPTIONS, '--resume-as', 'other'], /--resume-as needs .*, not "other"/],
    [[...INTERRUPT_OPTIONS, '--resume-as', 'both:other'], /--resume-as needs .*, not "both:other"/],
    [[...INTERRUPT_OPTIONS, '--resume-as', 'source:me'], /--resume-as needs .*, not "source:me"/],
  ])('refuses %j, and sends nothing', async (options, message) => {
    const send = vi.spyOn(FakeSpotify.prototype, 'send')

    await expect(linesOf('snapshot', ...options)).rejects.toThrow(message)

    expect(send).not.toHaveBeenCalled()
  })

  it.each(['plan', 'migrate'])('has no --resume-as in %s', async (command) => {
    await expect(linesOf(command, '--resume-as', 'source:other')).rejects.toThrow(/--resume-as/)
  })
})
