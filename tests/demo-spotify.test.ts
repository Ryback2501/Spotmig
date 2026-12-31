import { expect, it } from 'vitest'

import { demoParts } from './demo-parts.ts'

async function snapshotWith(problem: 'changing' | 'unavailable') {
  const { accountConnections, snapshotJob } = demoParts(problem)
  await accountConnections.connect('SOURCE')
  await accountConnections.connect('DESTINATION')
  await snapshotJob.run()
  return snapshotJob.snapshot()
}

it('changes "Focus" every time it is read, with the problem "changing"', async () => {
  const { playlists, categories } = await snapshotWith('changing')

  expect(playlists).toMatchObject([
    { kind: 'to-copy', playlist: { name: 'Road trip' } },
    { kind: 'to-copy', playlist: { name: 'Short list' } },
    { kind: 'skipped', playlist: { name: 'Focus' }, reason: 'source-changing' },
    { kind: 'to-follow' },
    { kind: 'to-follow' },
  ])
  expect(categories.podcasts.status).toBe('complete')
})

it('refuses to read the podcasts, with the problem "unavailable"', async () => {
  const { playlists, categories } = await snapshotWith('unavailable')

  expect(categories).toMatchObject({
    podcasts: { status: 'unavailable', entries: [] },
    episodes: { status: 'complete' },
    audiobooks: { status: 'complete' },
  })
  expect(playlists[2]).toMatchObject({ kind: 'to-copy', playlist: { name: 'Focus' } })
})
