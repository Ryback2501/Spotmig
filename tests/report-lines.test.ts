import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { linesOf } from './printed-lines.ts'

const NOTES = [
  'Note: listening-progress-not-transferred',
  'Note: remove-app-access (SOURCE and DESTINATION)',
]
const RETRY_OFFER = 'The failed items can be retried'
const REPORT = 'Final report'
const FAILING_ITEMS = [
  ...['migrate', '--select', 'playlists:"Road trip",podcasts', '--reject-item', 'Road trip:57'],
  ...['--not-in-destination', 'podcasts:1', '--report'],
]
const FAILING_REPORT = [
  REPORT,
  'Road trip: 247 migrated, 2 skipped, 1 failed',
  '    #57 Hollow Carnival: rejected-by-spotify',
  '    #120 Kitchen Recording: local-file',
  '    #200 (unavailable item): unavailable',
  'Podcasts: 4 migrated, 0 skipped, 1 failed',
  '    #0 Midnight Highway Radio Hour: not-available-in-destination-country',
  ...NOTES,
  RETRY_OFFER,
]

let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'final-report-'))
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

function lastReport(lines: readonly string[]): readonly string[] {
  return lines.slice(lines.lastIndexOf(REPORT))
}

function reportCount(lines: readonly string[]): number {
  return lines.filter((line) => line === REPORT).length
}

describe('sim migrate --report', () => {
  it('shows every playlist and category, the skipped items and the notes', async () => {
    const lines = await linesOf('migrate', '--report')

    expect(lastReport(lines)).toEqual([
      REPORT,
      'Road trip: 248 migrated, 2 skipped, 0 failed',
      '    #120 Kitchen Recording: local-file',
      '    #200 (unavailable item): unavailable',
      'Short list: 5 migrated, 0 skipped, 0 failed',
      'Focus: 12 migrated, 0 skipped, 0 failed',
      'Liked Songs: 119 migrated, 1 skipped, 0 failed',
      '    #30 (unavailable item): unavailable',
      'Albums: 30 migrated, 0 skipped, 0 failed',
      'Artists: 60 migrated, 0 skipped, 0 failed',
      'Followed playlists: 2 migrated, 0 skipped, 0 failed',
      'Podcasts: 5 migrated, 0 skipped, 0 failed',
      'Episodes: 10 migrated, 0 skipped, 0 failed',
      'Audiobooks: 4 migrated, 0 skipped, 0 failed',
      ...NOTES,
    ])
  })

  it('lists the failed items with their reasons, and offers a retry', async () => {
    const lines = await linesOf(...FAILING_ITEMS)

    expect(lastReport(lines)).toEqual(FAILING_REPORT)
  })

  it('makes a second report after the retry', async () => {
    const lines = await linesOf(...FAILING_ITEMS, '--then-retry-failed', '--accept-on-retry')

    expect(reportCount(lines)).toBe(2)
    expect(lines).toEqual(expect.arrayContaining(FAILING_REPORT))
    expect(lastReport(lines)).toEqual([
      REPORT,
      'Road trip: 248 migrated, 2 skipped, 0 failed',
      '    #120 Kitchen Recording: local-file',
      '    #200 (unavailable item): unavailable',
      'Podcasts: 4 migrated, 0 skipped, 1 failed',
      '    #0 Midnight Highway Radio Hour: not-available-in-destination-country',
      ...NOTES,
      RETRY_OFFER,
    ])
  })

  it('names what could not be read', async () => {
    const lines = await linesOf(
      ...['migrate', '--change-during-read', 'Focus', '--changes', '9'],
      ...['--unavailable', 'podcasts:403', '--report'],
    )

    expect(lastReport(lines)).toEqual(
      expect.arrayContaining(['Focus: skipped (source-changing)', 'Podcasts: unavailable']),
    )
  })

  it.each([
    [['--quota-at', 'add:2'], 'State: quota-exhausted'],
    [
      ['--interrupt-at', 'add:"Road trip":1', '--edit-destination', 'Road trip'],
      'State: waiting-for-choice (Road trip)',
    ],
  ])('prints no report when the job has not ended: %j', async (options, state) => {
    const file = join(folder, 'report.json')

    const lines = await linesOf('migrate', ...options, '--report', '--report-json', file)

    expect(reportCount(lines)).toBe(0)
    expect(lines.at(-1)).toBe(state)
    expect(existsSync(file)).toBe(false)
  })

  it.each([
    [
      'fresh-copy',
      'Road trip: 248 migrated, 2 skipped, 0 failed, edited-in-destination (fresh copy, the edited one is still there)',
    ],
    [
      'skip',
      'Road trip: 100 migrated, 2 skipped, 148 failed, edited-in-destination (left as it is)',
    ],
  ])('marks an edited playlist with the choice %s', async (choice, line) => {
    const lines = await linesOf(
      ...['migrate', '--interrupt-at', 'add:"Road trip":1', '--edit-destination', 'Road trip'],
      ...['--on-edited', choice, '--report'],
    )

    expect(lastReport(lines)).toContain(line)
    expect(lastReport(lines)).not.toContain(RETRY_OFFER)
  })

  it('covers in a later run only what the first one did not process', async () => {
    const lines = await linesOf(
      ...['migrate', '--select', 'playlists', '--change-during-read', 'Focus', '--changes', '9'],
      ...['--then-select', 'playlists,albums', '--report'],
    )

    expect(reportCount(lines)).toBe(2)
    expect(lines.filter((line) => line === 'Focus: skipped (source-changing)')).toHaveLength(2)
    expect(lastReport(lines)).toEqual([
      REPORT,
      'Albums: 30 migrated, 0 skipped, 0 failed',
      ...NOTES,
    ])
  })
})

describe('sim migrate --report-json', () => {
  it('writes the figures and items of the printed report, without any token', async () => {
    const file = join(folder, 'report.json')

    const lines = await linesOf(...FAILING_ITEMS, '--report-json', file)

    const text = readFileSync(file, 'utf8')
    expect(lines.at(-1)).toBe(`Final report written to ${file}`)
    expect(text).not.toContain('fake-token-')
    expect(JSON.parse(text)).toEqual({
      figures: { migratedCount: 251, skippedCount: 2, failedCount: 2, totalCount: 255 },
      playlists: [
        {
          status: 'processed',
          name: 'Road trip',
          figures: { migratedCount: 247, skippedCount: 2, failedCount: 1, totalCount: 250 },
          unmigratedItems: [
            { position: 57, itemName: 'Hollow Carnival', reason: 'rejected-by-spotify' },
            { position: 120, itemName: 'Kitchen Recording', reason: 'local-file' },
            { position: 200, itemName: null, reason: 'unavailable' },
          ],
          edit: null,
          verification: { matchCount: 247, regionalCount: 0 },
        },
      ],
      categories: [
        {
          status: 'processed',
          name: 'podcasts',
          figures: { migratedCount: 4, skippedCount: 0, failedCount: 1, totalCount: 5 },
          unmigratedItems: [
            {
              position: 0,
              itemName: 'Midnight Highway Radio Hour',
              reason: 'not-available-in-destination-country',
            },
          ],
        },
      ],
      notes: ['listening-progress-not-transferred', 'remove-app-access'],
      canRetry: true,
    })
  })

  it('replaces the file after the retry', async () => {
    const file = join(folder, 'report.json')
    const retry = ['--then-retry-failed', '--accept-on-retry']

    await linesOf(...FAILING_ITEMS, ...retry, '--report-json', file)

    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
      playlists: [{ figures: { migratedCount: 248, failedCount: 0 } }],
      canRetry: true,
    })
  })

  it('says why the file could not be written', async () => {
    const file = join(folder, 'missing', 'report.json')

    await expect(linesOf('migrate', '--report-json', file)).rejects.toThrow(
      `the final report could not be written to ${file}`,
    )
  })
})
