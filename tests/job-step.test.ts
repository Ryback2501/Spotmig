import { describe, expect, it } from 'vitest'

import { runningStep, unprocessedSteps } from '../src/engine/job-step.ts'
import type { MigrationJob } from '../src/engine/migration.ts'
import { categoryOf, migratableEntries, playlistNamed, playlistToCopy } from './small-snapshot.ts'

const JOB: MigrationJob = {
  playlists: [
    playlistToCopy('Rock', migratableEntries(2)),
    { kind: 'to-follow', playlist: playlistNamed('Pop') },
    playlistToCopy('Jazz', migratableEntries(3)),
    { kind: 'skipped', playlist: playlistNamed('Folk'), reason: 'source-changing' },
  ],
  categories: [
    { name: 'likedSongs', ...categoryOf(4) },
    { name: 'albums', ...categoryOf(5) },
  ],
}

describe('unprocessedSteps', () => {
  it('gives the steps in the order they run: the last playlist first, then the categories', () => {
    expect(unprocessedSteps(JOB).map(({ container }) => container.name)).toEqual([
      'Folk',
      'Jazz',
      'Rock',
      'likedSongs',
      'albums',
    ])
  })
})

describe('runningStep', () => {
  it('is the first step that is not processed, leaving out a skipped playlist', () => {
    expect(runningStep(unprocessedSteps(JOB))).toMatchObject({ container: { name: 'Jazz' } })
  })

  it('passes over the processed steps', () => {
    const [folk, jazz, ...laterSteps] = unprocessedSteps(JOB)
    const steps = [folk, jazz].flatMap((step) =>
      step === undefined ? [] : [{ ...step, isProcessed: true }],
    )

    expect(runningStep([...steps, ...laterSteps])).toMatchObject({ container: { name: 'Rock' } })
  })

  it('is nothing when every step is processed', () => {
    const steps = unprocessedSteps(JOB).map((step) => ({ ...step, isProcessed: true }))

    expect(runningStep(steps)).toBeNull()
  })
})
