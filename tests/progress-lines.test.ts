import { describe, expect, it } from 'vitest'

import { linesOf } from './printed-lines.ts'

interface ShownFigures {
  readonly name: string
  readonly migrated: number
  readonly skipped: number
  readonly failed: number
  readonly total: number
  readonly percentage: number
  readonly state: string | undefined
}

const FIGURES_LINE =
  /^(?:(.+): )?(\d+) migrated, (\d+) skipped(?:, (\d+) failed)? of (\d+) · (\d+)%(?: · (.+))?$/
const ROAD_TRIP_INTERRUPTED = ['migrate', '--interrupt-at', 'add:"Road trip":1', '--progress']
const EDITED = [...ROAD_TRIP_INTERRUPTED, '--edit-destination', 'Road trip']
const JOB = 'job'
const FIGURE_KEYS = ['migrated', 'skipped', 'failed', 'percentage'] as const

function shownFigures(lines: readonly string[]): readonly ShownFigures[] {
  return lines.flatMap((line) => {
    const match = FIGURES_LINE.exec(line)
    if (match === null) {
      return []
    }
    const [, name = JOB, migrated, skipped, failed = '0', total, percentage, state] = match
    return {
      name,
      migrated: Number(migrated),
      skipped: Number(skipped),
      failed: Number(failed),
      total: Number(total),
      percentage: Number(percentage),
      state,
    }
  })
}

function jobFigures(lines: readonly string[]): readonly ShownFigures[] {
  return shownFigures(lines).filter(({ name }) => name === JOB)
}

function goesDown(
  everyFigure: readonly ShownFigures[],
  key: (typeof FIGURE_KEYS)[number],
): boolean {
  return everyFigure.some((figures, index) => {
    const nextFigures = everyFigure[index + 1]
    return nextFigures !== undefined && nextFigures[key] < figures[key]
  })
}

function backwardSteps(lines: readonly string[]): readonly ShownFigures[] {
  const lastByName = new Map<string, ShownFigures>()
  return shownFigures(lines).filter((figures) => {
    const last = lastByName.get(figures.name)
    lastByName.set(figures.name, figures)
    return last !== undefined && figures.percentage < last.percentage
  })
}

describe('sim migrate --progress', () => {
  it('never goes backwards, never passes the total, and ends finished', async () => {
    const lines = await linesOf('migrate', '--progress')

    const figures = shownFigures(lines)
    expect(backwardSteps(lines)).toEqual([])
    expect(
      figures.filter(({ migrated, skipped, failed, total }) => migrated + skipped + failed > total),
    ).toEqual([])
    expect(lines).toContain('495 migrated, 3 skipped, 0 failed of 498 · 100% · finished')
    expect(jobFigures(lines).at(-1)?.state).toBe('finished')
    expect(
      jobFigures(lines)
        .slice(0, -1)
        .map(({ state }) => state),
    ).not.toContain('finished')
  })

  it('prints the same figures only once', async () => {
    const lines = await linesOf('migrate', '--progress')

    expect(lines.filter((line) => line === 'Focus: 12 migrated, 0 skipped of 12 · 100%')).toEqual([
      'Focus: 12 migrated, 0 skipped of 12 · 100%',
    ])
  })

  it('shows every playlist and category as its own step', async () => {
    const lines = await linesOf('migrate', '--progress')

    expect(lines).toEqual(
      expect.arrayContaining([
        'Focus: 12 migrated, 0 skipped of 12 · 100%',
        'Short list: 5 migrated, 0 skipped of 5 · 100%',
        'Road trip: 100 migrated, 0 skipped of 250 · 40%',
        'Road trip: 248 migrated, 2 skipped of 250 · 100%',
        'Liked Songs: 119 migrated, 1 skipped of 120 · 100%',
        'Albums: 30 migrated, 0 skipped of 30 · 100%',
        'Artists: 60 migrated, 0 skipped of 60 · 100%',
        'Followed playlists: 2 migrated, 0 skipped of 2 · 100%',
        'Podcasts: 5 migrated, 0 skipped of 5 · 100%',
        'Episodes: 10 migrated, 0 skipped of 10 · 100%',
        'Audiobooks: 4 migrated, 0 skipped of 4 · 100%',
      ]),
    )
  })

  it('prints the result lines and nothing else differently after the progress', async () => {
    const lines = await linesOf('migrate', '--progress')
    const resultLines = await linesOf('migrate')

    expect(lines.slice(-resultLines.length)).toEqual(resultLines)
  })

  it('continues with the same figures after an interruption', async () => {
    const lines = await linesOf(...ROAD_TRIP_INTERRUPTED)

    const interruptionIndex = lines.findIndex((line) => line.startsWith('Interrupted'))
    const [lastFigures] = jobFigures(lines.slice(interruptionIndex - 1, interruptionIndex))
    const [firstFigures] = shownFigures(lines.slice(interruptionIndex + 1))
    expect(lastFigures).toMatchObject({ migrated: 117, total: 498 })
    expect(firstFigures).toEqual(lastFigures)
    expect(backwardSteps(lines)).toEqual([])
    expect(jobFigures(lines).at(-1)).toMatchObject({ percentage: 100, state: 'finished' })
  })

  it('moves items the check does not find from migrated to failed', async () => {
    const lines = await linesOf('migrate', '--not-in-destination', 'episodes:2', '--progress')

    const saved = lines.indexOf('Episodes: 10 migrated, 0 skipped of 10 · 100%')
    const checked = lines.indexOf('Episodes: 8 migrated, 0 skipped, 2 failed of 10 · 100%')
    expect(saved).toBeGreaterThan(-1)
    expect(checked).toBeGreaterThan(saved)
    const [before] = jobFigures(lines.slice(saved + 1))
    const [after] = jobFigures(lines.slice(checked + 1))
    expect(after).toEqual({
      ...before,
      migrated: Number(before?.migrated) - 2,
      failed: 2,
    })
  })

  it('stays below 100% while an edited playlist waits for a choice', async () => {
    const lines = await linesOf(...EDITED)

    expect(jobFigures(lines).at(-1)).toEqual({
      name: JOB,
      migrated: 347,
      skipped: 1,
      failed: 0,
      total: 498,
      percentage: 69,
      state: 'waiting-for-choice (Road trip)',
    })
    expect(lines.at(-1)).toBe('State: waiting-for-choice (Road trip)')
  })

  it.each([
    ['skip', { migrated: 347, skipped: 3, failed: 148 }],
    ['fresh-copy', { migrated: 495, skipped: 3, failed: 0 }],
  ])('ends at 100%% after the choice %s, and no figure goes down', async (choice, figures) => {
    const lines = await linesOf(...EDITED, '--on-edited', choice)

    const everyFigure = jobFigures(lines)
    expect(everyFigure.at(-1)).toMatchObject({ ...figures, percentage: 100, state: 'finished' })
    expect(FIGURE_KEYS.filter((key) => goesDown(everyFigure, key))).toEqual([])
    expect(backwardSteps(lines)).toEqual([])
  })

  it('finishes at once when nothing is selected', async () => {
    const lines = await linesOf('migrate', '--select', 'none', '--progress')

    expect(lines.slice(-2)).toEqual([
      '0 migrated, 0 skipped, 0 failed of 0 · 100% · finished',
      'Nothing to migrate',
    ])
  })

  it('counts only what an earlier run did not process', async () => {
    const lines = await linesOf(
      ...['migrate', '--select', 'albums', '--then-select', 'albums,artists', '--progress'],
    )

    expect(jobFigures(lines).map(({ total }) => total)).toEqual(expect.arrayContaining([30, 60]))
    expect(jobFigures(lines).at(-1)).toMatchObject({ migrated: 60, total: 60, state: 'finished' })
  })

  it('shows what the retry repeats from an earlier run', async () => {
    const lines = await linesOf(
      ...['migrate', '--select', 'playlists', '--reject-item', 'Focus:2', '--then-select', 'all'],
      ...['--then-retry-failed', '--accept-on-retry', '--progress'],
    )

    expect(lines).toContain('241 migrated, 1 skipped, 1 failed of 243 · 100% · running')
    expect(lines).toContain('242 migrated, 1 skipped, 0 failed of 243 · 100% · finished')
    expect(
      lines.filter((line) => line === 'Focus: 12 migrated, 0 skipped of 12 · 100%'),
    ).toHaveLength(1)
  })

  it('moves a refused entry to migrated in the retry, at 100% all along', async () => {
    const lines = await linesOf(
      ...['migrate', '--select', 'liked', '--reject-item', 'liked:10', '--progress'],
      ...['--then-retry-failed', '--accept-on-retry'],
    )

    const finishedFigures = jobFigures(lines).filter(({ state }) => state === 'finished')
    expect(finishedFigures).toMatchObject([
      { migrated: 118, failed: 1, percentage: 100 },
      { migrated: 119, failed: 0, percentage: 100 },
    ])
    expect(backwardSteps(lines)).toEqual([])
  })
})

describe('the job state in the progress', () => {
  it.each([
    [['--rate-limit-at', 'add:2', '--retry-after', '30'], 'waiting-rate-limit, until 32500 ms'],
    [['--quota-at', 'add:2', '--retry-after', '3600'], 'quota-exhausted, not before 3602500 ms'],
    [['--invalid-grant', 'destination'], 'sign-in-needed (DESTINATION)'],
    [['--inject', '403:add:2'], 'paused-forbidden (DESTINATION)'],
    [['--inject', '400:create:2'], 'paused-error (400)'],
    [['--pause-at', 'add:2'], 'paused'],
  ])('shows it for %j', async (options, state) => {
    const lines = await linesOf('migrate', ...options, '--progress')

    expect(jobFigures(lines).map((figures) => figures.state)).toContain(state)
  })

  it('runs again after the rate limit', async () => {
    const options = ['--rate-limit-at', 'add:2', '--retry-after', '30']

    const lines = await linesOf('migrate', ...options, '--progress')

    const states = jobFigures(lines).map(({ state }) => state)
    const waitIndex = states.indexOf('waiting-rate-limit, until 32500 ms')
    expect(states[waitIndex + 1]).toBe('running')
    expect(states.at(-1)).toBe('finished')
  })
})

describe('sim snapshot --progress', () => {
  it('shows only its own progress, up to 9 of 9', async () => {
    const lines = await linesOf('snapshot', '--progress')

    const progressLines = lines.filter((line) => line.startsWith('Snapshot:'))
    expect(progressLines[0]).toBe('Snapshot: 0 read, total not known yet')
    expect(progressLines.slice(1)).toEqual(
      [0, 11, 22, 33, 44, 55, 66, 77, 88, 100].map(
        (percentage, readCount) => `Snapshot: ${readCount} of 9 · ${percentage}%`,
      ),
    )
    expect(shownFigures(lines)).toEqual([])
    expect(lines.slice(progressLines.length)).toEqual(await linesOf('snapshot'))
  })

  it('still says that it waits when a fresh engine continues during a rate limit', async () => {
    const options = ['--rate-limit-at', '9', '--retry-after', '30', '--interrupt-during-wait']

    const lines = await linesOf('snapshot', ...options, '--progress')

    const waitLines = lines.filter((line) => line.includes('waiting-rate-limit'))
    expect(waitLines).toHaveLength(2)
    expect(waitLines[0]).toMatch(/^Snapshot: 1 of 9 · 11% · waiting-rate-limit, until \d+ ms$/)
    expect(waitLines[1]).toBe(waitLines[0])
  })

  it('is shown by migrate too, before the migration', async () => {
    const lines = await linesOf('migrate', '--progress')

    const lastSnapshotIndex = lines.lastIndexOf('Snapshot: 9 of 9 · 100%')
    const firstJobIndex = lines.indexOf('0 migrated, 0 skipped, 0 failed of 498 · 0% · running')
    expect(lastSnapshotIndex).toBeGreaterThan(-1)
    expect(firstJobIndex).toBeGreaterThan(lastSnapshotIndex)
  })
})
