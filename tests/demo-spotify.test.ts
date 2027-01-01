import { expect, it } from 'vitest'

import type { DemoOptions } from '../src/fake/demo-spotify.ts'
import { demoParts } from './demo-parts.ts'

async function snapshotWith(options: Partial<DemoOptions>) {
  const { accountConnections, snapshotJob } = demoParts(options)
  await accountConnections.connect('SOURCE')
  await accountConnections.connect('DESTINATION')
  await snapshotJob.run()
  return snapshotJob.snapshot()
}

it('changes "Focus" every time it is read, with the problem "changing"', async () => {
  const { playlists, categories } = await snapshotWith({ problem: 'changing' })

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
  const { playlists, categories } = await snapshotWith({ problem: 'unavailable' })

  expect(categories).toMatchObject({
    podcasts: { status: 'unavailable', entries: [] },
    episodes: { status: 'complete' },
    audiobooks: { status: 'complete' },
  })
  expect(playlists[2]).toMatchObject({ kind: 'to-copy', playlist: { name: 'Focus' } })
})

it('has one playlist of 5,000 entries and 3,000 liked songs, in the large library', async () => {
  const { playlists, categories } = await snapshotWith({ libraryName: 'large' })

  expect(playlists).toMatchObject([{ kind: 'to-copy', playlist: { name: 'Everything' } }])
  expect(
    playlists.flatMap((playlist) => ('entries' in playlist ? playlist.entries : [])),
  ).toHaveLength(5000)
  expect(categories.likedSongs.entries).toHaveLength(3000)
  expect(categories.albums.entries).toEqual([])
  expect(categories.artists.entries).toEqual([])
  expect(categories.followedPlaylists.entries).toEqual([])
  expect(categories.podcasts.entries).toEqual([])
  expect(categories.episodes.entries).toEqual([])
  expect(categories.audiobooks.entries).toEqual([])
})

it('responds every 20 ms with no gap, in the large library', async () => {
  const { accountConnections, clock } = demoParts({ libraryName: 'large' })
  const startTime = clock.now()

  await accountConnections.connect('SOURCE')
  await accountConnections.connect('DESTINATION')

  expect(clock.now() - startTime).toBe(40)
})

it('changes "Everything" in the large library, with the problem "changing"', async () => {
  const { playlists } = await snapshotWith({ problem: 'changing', libraryName: 'large' })

  expect(playlists).toMatchObject([
    { kind: 'skipped', playlist: { name: 'Everything' }, reason: 'source-changing' },
  ])
})
