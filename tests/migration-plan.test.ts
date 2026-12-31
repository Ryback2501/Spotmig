import { describe, expect, it } from 'vitest'

import { migrationPlan } from '../src/engine/migration-plan.ts'
import type { SnapshotPlaylist } from '../src/engine/snapshot-playlists.ts'
import type { SnapshotCategory } from '../src/engine/source-snapshot.ts'
import {
  categoryOf,
  migratableEntries,
  playlistNamed,
  playlistToCopy,
  selectionOf,
  snapshotOf,
  unavailableEntry,
} from './small-snapshot.ts'

const CHANGING: SnapshotPlaylist = {
  kind: 'skipped',
  playlist: playlistNamed('Changing'),
  reason: 'source-changing',
}
const UNAVAILABLE: SnapshotCategory = { status: 'unavailable', entries: [] }

describe('the items of a migration plan', () => {
  it('holds only what is selected, in the order of the snapshot', () => {
    const playlists = ['Rock', 'Jazz', 'Folk'].map((name) =>
      playlistToCopy(name, migratableEntries(2)),
    )
    const snapshot = snapshotOf(playlists, { likedSongs: categoryOf(3), artists: categoryOf(4) })

    const plan = migrationPlan(snapshot, selectionOf(['Folk', 'Rock'], ['artists', 'likedSongs']))

    expect(plan.playlists.map(({ playlist }) => playlist.name)).toEqual(['Rock', 'Folk'])
    expect(plan.categories.map(({ name }) => name)).toEqual(['likedSongs', 'artists'])
    expect(plan).toMatchObject({ itemCount: 11, playlistEntryCount: 4 })
  })

  it('lists each skipped entry with its place, name and reason, and counts it as an item', () => {
    const [song] = migratableEntries(1)
    const localFile = { position: 1, item: song?.item ?? null, skipReason: 'local-file' } as const
    const snapshot = snapshotOf([playlistToCopy('Rock', [...migratableEntries(1), localFile])], {
      likedSongs: { status: 'complete', entries: [unavailableEntry(0)] },
    })

    const plan = migrationPlan(snapshot, selectionOf(['Rock'], ['likedSongs']))

    expect(plan.itemCount).toBe(3)
    expect(plan.skippedEntries).toEqual([
      {
        container: { kind: 'playlist', name: 'Rock' },
        position: 1,
        itemName: 'Song 0',
        reason: 'local-file',
      },
      {
        container: { kind: 'category', name: 'likedSongs' },
        position: 0,
        itemName: null,
        reason: 'unavailable',
      },
    ])
  })

  it('keeps a changing playlist and an unavailable category, with no items or requests', () => {
    const snapshot = snapshotOf([CHANGING], { podcasts: UNAVAILABLE })

    const plan = migrationPlan(snapshot, selectionOf(['Changing'], ['podcasts']))

    expect(plan).toMatchObject({
      playlists: [{ kind: 'skipped', reason: 'source-changing' }],
      categories: [{ name: 'podcasts', status: 'unavailable' }],
      itemCount: 0,
      skippedEntries: [],
      requestEstimate: { fast: 0, exactOrder: 0 },
    })
  })
})

describe('the request estimate of a migration plan', () => {
  it.each([
    [0, 1],
    [1, 3],
    [100, 3],
    [101, 5],
    [250, 7],
  ])('for a playlist with %i migratable entries is %i', (entryCount, requestCount) => {
    const snapshot = snapshotOf([playlistToCopy('Rock', migratableEntries(entryCount))])

    const plan = migrationPlan(snapshot, selectionOf(['Rock']))

    expect(plan.requestEstimate).toEqual({ fast: requestCount, exactOrder: requestCount })
  })

  it('leaves out the skipped entries', () => {
    const entries = [...migratableEntries(100), unavailableEntry(100)]

    const plan = migrationPlan(snapshotOf([playlistToCopy('Rock', entries)]), selectionOf(['Rock']))

    expect(plan.requestEstimate).toEqual({ fast: 3, exactOrder: 3 })
  })

  it.each([
    ['albums', 40, 1],
    ['albums', 41, 2],
    ['artists', 41, 2],
    ['followedPlaylists', 41, 2],
    ['podcasts', 40, 2],
    ['podcasts', 41, 4],
    ['episodes', 41, 4],
    ['audiobooks', 41, 4],
  ] as const)('for %s with %i items is %i', (categoryName, count, requestCount) => {
    const snapshot = snapshotOf([], { [categoryName]: categoryOf(count) })

    const plan = migrationPlan(snapshot, selectionOf([], [categoryName]))

    expect(plan.requestEstimate).toEqual({ fast: requestCount, exactOrder: requestCount })
  })

  it('leaves out the skipped items of a category, in saves and in checks', () => {
    const entries = [...categoryOf(40).entries, unavailableEntry(40)]
    const snapshot = snapshotOf([], { podcasts: { status: 'complete', entries } })

    const plan = migrationPlan(snapshot, selectionOf([], ['podcasts']))

    expect(plan.requestEstimate).toEqual({ fast: 2, exactOrder: 2 })
  })

  it('saves Liked Songs one by one only in Exact order', () => {
    const snapshot = snapshotOf([], { likedSongs: categoryOf(41) })

    const plan = migrationPlan(snapshot, selectionOf([], ['likedSongs']))

    expect(plan.requestEstimate).toEqual({ fast: 2, exactOrder: 41 })
  })
})

describe('the playlist a migration plan suggests first', () => {
  const long = playlistToCopy('Long', migratableEntries(9))
  const short = playlistToCopy('Short', migratableEntries(2))
  const equallyShort = playlistToCopy('Equally short', migratableEntries(2))
  const withNothingToCopy = playlistToCopy('Nothing to copy', [unavailableEntry(0)])

  it('is the selected one with the fewest entries', () => {
    const snapshot = snapshotOf([long, short])

    expect(migrationPlan(snapshot, selectionOf(['Long', 'Short'])).suggestedPlaylist).toEqual(short)
    expect(migrationPlan(snapshot, selectionOf(['Long'])).suggestedPlaylist).toEqual(long)
  })

  it('goes by all the entries, not only by those that can be migrated', () => {
    const mostlySkipped = playlistToCopy('Mostly skipped', [
      ...migratableEntries(1),
      unavailableEntry(1),
      unavailableEntry(2),
    ])

    const plan = migrationPlan(
      snapshotOf([mostlySkipped, short]),
      selectionOf(['Mostly skipped', 'Short']),
    )

    expect(plan.suggestedPlaylist).toEqual(short)
  })

  it('is the first in the order of SOURCE when two are equally short', () => {
    const plan = migrationPlan(
      snapshotOf([long, short, equallyShort]),
      selectionOf(['Equally short', 'Short', 'Long']),
    )

    expect(plan.suggestedPlaylist).toEqual(short)
  })

  it('is never a playlist that is skipped or has nothing to copy', () => {
    const snapshot = snapshotOf([CHANGING, withNothingToCopy, long])

    const plan = migrationPlan(snapshot, selectionOf(['Changing', 'Nothing to copy', 'Long']))

    expect(plan.suggestedPlaylist).toEqual(long)
  })

  it('is missing when no selected playlist can be copied', () => {
    const snapshot = snapshotOf([long, withNothingToCopy], { likedSongs: categoryOf(3) })

    const plan = migrationPlan(snapshot, selectionOf(['Nothing to copy'], ['likedSongs']))

    expect(plan.suggestedPlaylist).toBeNull()
  })
})
