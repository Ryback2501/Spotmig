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
    update.phase === 'snapshot' ? [update.readCount, update.totalCount] : null,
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
  expect(updates.at(-1)).toEqual({ phase: 'snapshot', state: RUNNING, readCount: 8, totalCount: 8 })
})

it('counts a category that is unavailable, and a playlist that kept changing', async () => {
  const { fakeSpotify, take, updates } = preparedSnapshot()
  fakeSpotify.refuseReads('/me/audiobooks', 403)
  fakeSpotify.changeDuringReads('Mix', 3)

  await take()

  expect(readCounts(updates).at(-1)).toEqual([8, 8])
})
