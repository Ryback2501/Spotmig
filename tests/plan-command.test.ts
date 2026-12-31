import { describe, expect, it } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'

function planReport(...options: readonly string[]): Promise<string> {
  return simulationReport(['plan', ...options])
}

describe('sim plan', () => {
  it('prints the whole plan of the demo library', async () => {
    expect(await planReport()).toBe(
      [
        '- Road trip: 250 entries, 248 migratable, 2 skipped',
        '- Short list: 5 entries, 5 migratable, 0 skipped',
        '- Focus: 12 entries, 12 migratable, 0 skipped',
        '- Liked Songs: 120 entries, 119 migratable, 1 skipped',
        '- Albums: 30 entries, 30 migratable, 0 skipped',
        '- Artists: 60 entries, 60 migratable, 0 skipped',
        '- Followed playlists: 2 entries, 2 migratable, 0 skipped',
        '- Podcasts: 5 entries, 5 migratable, 0 skipped',
        '- Episodes: 10 entries, 10 migratable, 0 skipped',
        '- Audiobooks: 4 entries, 4 migratable, 0 skipped',
        'Total: 498 items (267 playlist entries), 495 migratable, 3 skipped',
        'Road trip #120 Kitchen Recording: local-file',
        'Road trip #200 (unavailable item): unavailable',
        'Liked Songs #30 (unavailable item): unavailable',
        'Estimated requests: Fast 26 · Exact order 142',
        'Try first: Short list (5 entries)',
      ].join('\n'),
    )
  })

  it('refuses the options that only snapshot has', async () => {
    await expect(planReport('--show', 'Focus')).rejects.toThrow(/--show/)
    await expect(planReport('--export', 'plan.json')).rejects.toThrow(/--export/)
    await expect(planReport('--interrupt-at', '4')).rejects.toThrow(/--interrupt-at/)
  })

  it('is named among the commands', async () => {
    await expect(simulationReport([])).rejects.toThrow(/\bplan\b/)
  })
})

describe('sim plan --select', () => {
  it('plans one playlist', async () => {
    expect(await planReport('--select', 'playlists:Short list')).toBe(
      [
        '- Short list: 5 entries, 5 migratable, 0 skipped',
        'Total: 5 items (5 playlist entries), 5 migratable, 0 skipped',
        'Estimated requests: Fast 3 · Exact order 3',
        'Try first: Short list (5 entries)',
      ].join('\n'),
    )
  })

  it('plans Liked Songs with both estimates and no suggestion', async () => {
    expect(await planReport('--select', 'liked')).toBe(
      [
        '- Liked Songs: 120 entries, 119 migratable, 1 skipped',
        'Total: 120 items (0 playlist entries), 119 migratable, 1 skipped',
        'Liked Songs #30 (unavailable item): unavailable',
        'Estimated requests: Fast 3 · Exact order 119',
      ].join('\n'),
    )
  })

  it('counts Liked Songs once when the library is selected too', async () => {
    const report = await planReport('--select', 'library,liked')

    expect(report).toContain('Total: 231 items (0 playlist entries), 230 migratable, 1 skipped')
    expect(report).toContain('Estimated requests: Fast 13 · Exact order 129')
    expect(report).toBe(await planReport('--select', 'library'))
  })

  it('says there is nothing to migrate when nothing is selected', async () => {
    expect(await planReport('--select', 'none')).toBe(
      'Total: 0 items (0 playlist entries), 0 migratable, 0 skipped\nNothing to migrate',
    )
  })

  it.each([
    ['playlists:"Friends\' mix"', /"Friends' mix"/],
    ['songs', /"songs"/],
    ['none,liked', /"none"/],
  ])('refuses %s and names what is wrong', async (text, wrongPart) => {
    await expect(planReport('--select', text)).rejects.toThrow(wrongPart)
  })
})

describe('sim plan of a snapshot with something missing', () => {
  it('shows an unavailable category, without items or requests', async () => {
    const report = await planReport('--unavailable', 'audiobooks:403')

    expect(report).toContain('- Audiobooks: unavailable\n')
    expect(report).toContain('Total: 494 items (267 playlist entries), 491 migratable, 3 skipped')
    expect(report).toContain('Estimated requests: Fast 24 · Exact order 140')
  })

  it('shows a changing playlist as skipped, without items or requests', async () => {
    const report = await planReport('--change-during-read', 'Road trip', '--changes', '5')

    expect(report).toContain('- Road trip: skipped (source-changing)\n')
    expect(report).toContain('Total: 248 items (17 playlist entries), 247 migratable, 1 skipped')
    expect(report).toContain('Estimated requests: Fast 19 · Exact order 135')
    expect(report).not.toContain('Road trip #')
  })

  it('suggests the next shortest playlist when the shortest is skipped', async () => {
    const report = await planReport('--change-during-read', 'Short list', '--changes', '5')

    expect(report).toContain('- Short list: skipped (source-changing)\n')
    expect(report).toContain('Total: 493 items (262 playlist entries), 490 migratable, 3 skipped')
    expect(report).toContain('Estimated requests: Fast 23 · Exact order 139')
    expect(report).toContain('Try first: Focus (12 entries)')
  })
})

describe('sim plan --log-requests', () => {
  it('sends only the requests of the snapshot, then prints the plan', async () => {
    const snapshotReport = await simulationReport(['snapshot', '--log-requests'])
    const snapshotRequests = snapshotReport.split('\n').slice(0, 20)

    const report = await planReport('--log-requests')

    expect(snapshotRequests.at(-1)).toMatch(/^#20 .*GET/)
    expect(report).toBe([...snapshotRequests, await planReport()].join('\n'))
  })
})
