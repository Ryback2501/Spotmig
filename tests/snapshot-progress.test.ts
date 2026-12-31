import { expect, it } from 'vitest'

import { ObservedSnapshotStorage } from '../src/engine/observed-snapshot-storage.ts'
import type { ProgressUpdate } from '../src/engine/progress-update.ts'
import { SnapshotProgress } from '../src/engine/snapshot-progress.ts'
import { takeSourceSnapshot } from '../src/engine/source-snapshot.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { SourceClient } from '../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../src/storage/memory-snapshot-storage.ts'
import { SOURCE_IDS } from './account-parts.ts'
import { playlistOf, sourceWith, trackEntry } from './small-source.ts'
import { withToken } from './with-token.ts'

const RUNNING = { state: 'running' } as const

function preparedSnapshot() {
  const entries = Array.from({ length: 101 }, (_, position) => trackEntry(`song ${position}`))
  const followedPlaylist = playlistOf({
    id: 'pop',
    name: 'Pop',
    owner: { id: 'friend', display_name: 'Friend' },
  })
  const source = sourceWith(
    playlistOf({ entries }),
    playlistOf({ id: 'jazz', name: 'Jazz' }),
    followedPlaylist,
  )
  const fakeSpotify = new FakeSpotify(source)
  const snapshotStorage = new MemorySnapshotStorage()
  const updates: ProgressUpdate[] = []
  const progress = new SnapshotProgress(snapshotStorage, (update) => updates.push(update))
  const sourceClient = new SourceClient(withToken(fakeSpotify, source.accessToken))
  const take = () =>
    takeSourceSnapshot(
      sourceClient,
      new ObservedSnapshotStorage(snapshotStorage, progress),
      SOURCE_IDS,
    )
  return { fakeSpotify, progress, take, updates }
}

function readCounts(updates: readonly ProgressUpdate[]) {
  return updates.map((update) =>
    update.phase === 'snapshot' ? [update.readParts.length, update.totalCount] : null,
  )
}

it('counts the owned playlists and the library categories that were read', async () => {
  const { progress, take, updates } = preparedSnapshot()

  await progress.report(RUNNING)
  await take()

  expect(readCounts(updates)).toEqual([
    [0, null],
    ...Array.from({ length: 9 }, (_, readCount) => [readCount, 8]),
  ])
  expect(updates.at(-1)).toMatchObject({ phase: 'snapshot', state: RUNNING, totalCount: 8 })
})

it('names each playlist and category once it was read, in that order', async () => {
  const { take, updates } = preparedSnapshot()

  await take()

  expect(updates.at(3)).toMatchObject({
    readParts: [
      { kind: 'playlist', playlist: { id: 'mix', name: 'Mix', coverUrl: null } },
      { kind: 'playlist', playlist: { id: 'jazz', name: 'Jazz' } },
      { kind: 'category', name: 'likedSongs' },
    ],
  })
  expect(updates.at(-1)).toMatchObject({
    readParts: [
      { playlist: { name: 'Mix' } },
      { playlist: { name: 'Jazz' } },
      { name: 'likedSongs' },
      { name: 'albums' },
      { name: 'artists' },
      { name: 'podcasts' },
      { name: 'episodes' },
      { name: 'audiobooks' },
    ],
  })
})

it('counts a category that is unavailable, and a playlist that kept changing', async () => {
  const { fakeSpotify, take, updates } = preparedSnapshot()
  fakeSpotify.refuseReads('/me/audiobooks', 403)
  fakeSpotify.changeDuringReads('Mix', 3)

  await take()

  expect(readCounts(updates).at(-1)).toEqual([8, 8])
})
