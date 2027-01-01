import { describe, expect, it } from 'vitest'

import { linesOf, loggedRequests, refreshLines } from './printed-lines.ts'

const INDEXED_DB = ['--store', 'indexeddb']
const RECORD_LINE = /^(\S+) {2}schemaVersion (\d+) {2}(.+)$/
const RECORD_COUNT_LINE = /^Stored records: (\d+)$/

interface PrintedRecord {
  readonly key: string
  readonly schemaVersion: number
  readonly value: string
}

function printedRecords(lines: readonly string[]): readonly PrintedRecord[] {
  return lines.flatMap((line) => {
    const [, key = '', schemaVersion, value] = RECORD_LINE.exec(line) ?? []
    return value === undefined ? [] : [{ key, schemaVersion: Number(schemaVersion), value }]
  })
}

function recordCounts(lines: readonly string[]): readonly number[] {
  return lines.flatMap((line) => {
    const [, count] = RECORD_COUNT_LINE.exec(line) ?? []
    return count === undefined ? [] : [Number(count)]
  })
}

describe('sim migrate --store indexeddb', () => {
  it.each([
    [['--report']],
    [['--report', '--interrupt-at', '30', '--progress']],
    [
      [
        ...['--interrupt-at', 'add:"Road trip":1', '--edit-destination', 'Road trip'],
        ...['--on-edited', 'fresh-copy', '--report', '--log-requests'],
      ],
    ],
    [
      [
        ...['--reject-item', 'Road trip:57', '--not-in-destination', 'episodes:2', '--report'],
        ...['--then-retry-failed', '--accept-on-retry'],
      ],
    ],
    [['--rate-limit-at', '9', '--retry-after', '30']],
    [['--quota-at', 'add:2', '--retry-after', '30', '--resume-after', '30']],
  ])('prints the same as in memory: %j', async (options) => {
    const lines = await linesOf('migrate', ...INDEXED_DB, ...options)

    expect(lines).toEqual(await linesOf('migrate', ...options))
  })

  it('stores records of this version only, under its own name, and never a token', async () => {
    const lines = await linesOf(
      ...['migrate', ...INDEXED_DB, '--interrupt-at', '30', '--dump-storage'],
    )

    const records = printedRecords(lines)
    expect(recordCounts(lines)).toEqual([records.length])
    expect(records.length).toBeGreaterThan(20)
    expect(records.filter(({ key }) => !key.startsWith('spotmig:'))).toEqual([])
    expect(records.filter(({ schemaVersion }) => schemaVersion !== 1)).toEqual([])
    expect(lines.join('\n')).not.toContain('fake-token-')
    expect(lines.findIndex((line) => RECORD_COUNT_LINE.test(line))).toBe(
      lines.findIndex((line) => line.startsWith('Interrupted')) + 1,
    )
  })

  it('prints the records at the end of a run without an interruption', async () => {
    const lines = await linesOf(
      ...['migrate', ...INDEXED_DB, '--dump-storage', '--quota-at', 'add:2'],
    )

    expect(recordCounts(lines)).toEqual([printedRecords(lines).length])
    expect(printedRecords(lines).map(({ key }) => key)).toContain('spotmig:pause')
    expect(lines.at(-1)).toBe('State: quota-exhausted')
  })

  it('refuses a job that a newer version saved, and leaves it as it is', async () => {
    const lines = await linesOf(
      ...['migrate', ...INDEXED_DB, '--seed-newer-job', '--dump-storage', '--log-requests'],
    )

    expect(loggedRequests(lines)).toEqual([])
    expect(refreshLines(lines)).toEqual([])
    expect(lines.at(-1)).toBe('Resume refused: saved-by-newer-version')
    expect(recordCounts(lines)).toEqual([2])
    expect(printedRecords(lines)).toEqual([
      {
        key: 'spotmig:account-profile-by-role',
        schemaVersion: 2,
        value: '{"SOURCE":"demo-source-account","DESTINATION":"demo-destination-account"}',
      },
      { key: 'spotmig:pause', schemaVersion: 2, value: '{"state":"paused"}' },
    ])
  })

  it('discards the job without touching DESTINATION', async () => {
    const lines = await linesOf(
      ...['migrate', ...INDEXED_DB, '--interrupt-at', '30', '--discard', '--dump-storage'],
      ...['--log-requests', '--show-destination', 'Focus'],
    )

    expect(loggedRequests(lines).at(-1)?.number).toBe(30)
    const discardIndex = lines.indexOf('Interrupted after request 30: the job is discarded')
    expect(discardIndex).toBeGreaterThan(-1)
    expect(loggedRequests(lines.slice(discardIndex))).toEqual([])
    expect(recordCounts(lines)).toEqual([0])
    expect(printedRecords(lines)).toEqual([])
    expect(lines).toContain('Focus: 12 entries')
  })

  it.each([
    [['--store', 'disk'], '--store needs memory or indexeddb, not "disk"'],
    [['--dump-storage'], '--dump-storage needs --store indexeddb'],
    [['--seed-newer-job'], '--seed-newer-job needs --store indexeddb'],
    [['--discard', '--interrupt-at', '30'], '--discard needs --store indexeddb'],
    [['--discard', ...INDEXED_DB], '--discard needs --interrupt-at'],
  ])('refuses the options %j', async (options, message) => {
    await expect(linesOf('migrate', ...options)).rejects.toThrow(message)
  })
})

describe('sim interrupt-everywhere --store indexeddb', { timeout: 30_000 }, () => {
  it('continues every run as in memory', async () => {
    expect(await linesOf('interrupt-everywhere', ...INDEXED_DB)).toEqual([
      '47 requests × 2 modes: all 94 runs equal the uninterrupted run',
    ])
  })
})
