import { describe, expect, it } from 'vitest'

import { hasUnprocessedItems, jobLibrary } from '../src/engine/job-library.ts'
import type { SnapshotPlaylist } from '../src/engine/snapshot-playlists.ts'
import { MemoryMigrationStorage } from '../src/storage/memory-migration-storage.ts'
import {
  categoryOf,
  migratableEntries,
  playlistNamed,
  playlistToCopy,
  selectionOf,
  snapshotOf,
} from './small-snapshot.ts'

const ROCK = playlistToCopy('Rock', migratableEntries(3))
const JAZZ = playlistToCopy('Jazz', migratableEntries(2))
const CHANGING: SnapshotPlaylist = {
  kind: 'skipped',
  playlist: playlistNamed('Changing'),
  reason: 'source-changing',
}
const NO_FAILURES = { status: 'saved', savedCount: 4, failedItems: [] } as const

describe('jobLibrary', () => {
  it('has everything unprocessed before the first run', async () => {
    const snapshot = snapshotOf([ROCK, JAZZ], { albums: categoryOf(4) })

    const library = await jobLibrary(snapshot, new MemoryMigrationStorage())

    expect(library).toEqual({
      snapshot,
      unprocessed: selectionOf(
        ['Rock', 'Jazz'],
        [
          'likedSongs',
          'albums',
          'artists',
          'followedPlaylists',
          'podcasts',
          'episodes',
          'audiobooks',
        ],
      ),
    })
    expect(hasUnprocessedItems(library)).toBe(true)
  })

  it('leaves out each playlist and category that a run has processed', async () => {
    const migrationStorage = new MemoryMigrationStorage()
    await migrationStorage.markPlaylistProcessed('Jazz')
    await migrationStorage.saveCategoryResult('albums', NO_FAILURES)
    await migrationStorage.saveCategoryResult('podcasts', { status: 'unavailable' })

    const { unprocessed } = await jobLibrary(snapshotOf([ROCK, JAZZ]), migrationStorage)

    expect(unprocessed).toEqual(
      selectionOf(
        ['Rock'],
        ['likedSongs', 'artists', 'followedPlaylists', 'episodes', 'audiobooks'],
      ),
    )
  })

  it('still has unprocessed items while one category is left', async () => {
    const migrationStorage = new MemoryMigrationStorage()
    await migrationStorage.markPlaylistProcessed('Rock')
    const snapshot = snapshotOf([ROCK], { albums: categoryOf(4) })

    expect(hasUnprocessedItems(await jobLibrary(snapshot, migrationStorage))).toBe(true)
  })

  it('has no unprocessed items when only what cannot be migrated is left', async () => {
    const migrationStorage = new MemoryMigrationStorage()
    await migrationStorage.markPlaylistProcessed('Rock')
    await migrationStorage.saveCategoryResult('albums', NO_FAILURES)
    const snapshot = snapshotOf([ROCK, CHANGING], {
      albums: categoryOf(4),
      podcasts: { status: 'unavailable', entries: [] },
    })

    expect(hasUnprocessedItems(await jobLibrary(snapshot, migrationStorage))).toBe(false)
  })
})
