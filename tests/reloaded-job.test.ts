import { describe, expect, it, vi } from 'vitest'

import { StorageError } from '../src/engine/storage-error.ts'
import { NO_HISTORY } from '../src/fake/demo-storage.ts'
import { type KeptDemo, newKeptDemo } from './demo-parts.ts'
import { type DemoReload, demoWithSnapshot, openedDemo } from './reloaded-demo.ts'
import { FINAL_FIGURES } from './reviewed-demo.ts'

const TAB_CLOSED = 'the tab was closed'

async function closeDuringStart(kept: KeptDemo, reload: DemoReload): Promise<void> {
  const demo = await openedDemo(kept, reload)
  await expect(demo.start()).rejects.toThrow(TAB_CLOSED)
}

async function closeDuringResume(kept: KeptDemo, reload: DemoReload): Promise<void> {
  const demo = await openedDemo(kept, reload)
  await expect(demo.resume()).rejects.toThrow(TAB_CLOSED)
}

async function expectOneCopyOfEach(kept: KeptDemo): Promise<void> {
  const { writes } = await kept.demoStorage.history()
  expect(writes.filter(({ url }) => url.endsWith('/me/playlists'))).toHaveLength(3)
  const addedUris = writes
    .filter(({ url }) => url.endsWith('/items'))
    .flatMap(({ body }) => Reflect.get(Object(body), 'uris') as readonly string[])
  expect(addedUris).toHaveLength(265)
}

describe('a job that is opened again', () => {
  it('has no stage before the snapshot is started', async () => {
    const { stage } = await openedDemo(newKeptDemo())

    expect(await stage()).toBe('not-started')
  })

  it('goes on with its snapshot from where it was', async () => {
    const kept = newKeptDemo()
    const closedDemo = await openedDemo(kept, { requestCount: 8 })
    await expect(closedDemo.snapshotJob.run()).rejects.toThrow(TAB_CLOSED)
    const { latestUpdate, snapshotJob, stage, updates } = await openedDemo(kept)
    expect(await stage()).toBe('snapshot')

    expect(await snapshotJob.run()).toEqual({ status: 'finished' })

    expect(updates[0]).toMatchObject({ totalCount: 9 })
    expect(updates[0]).not.toMatchObject({ readParts: [] })
    expect(latestUpdate()).toMatchObject({ state: { state: 'finished' }, totalCount: 9 })
    expect(latestUpdate()).toHaveProperty('readParts.length', 9)
    expect(await stage()).toBe('review')
  })

  it.each(Array.from({ length: 26 }, (_, index) => index + 3))(
    'copies nothing twice after it was closed at request %i of the migration',
    async (requestCount) => {
      const kept = await demoWithSnapshot()
      await closeDuringStart(kept, { requestCount })
      const { latestUpdate, resume, stage } = await openedDemo(kept)
      expect(await stage()).toBe('migration')

      expect(await resume()).toEqual({ status: 'finished' })

      expect(latestUpdate()).toMatchObject({ jobFigures: FINAL_FIGURES })
      await expectOneCopyOfEach(kept)
      expect(await stage()).toBe('result')
    },
  )

  it('ends with everything migrated after ten reloads', async () => {
    const kept = await demoWithSnapshot()
    await closeDuringStart(kept, { requestCount: 5 })
    for (const requestCount of [4, 5, 4, 5, 4, 5, 4, 5, 4]) {
      await closeDuringResume(kept, { requestCount })
    }
    const { report, resume } = await openedDemo(kept)

    expect(await resume()).toEqual({ status: 'finished' })

    expect((await report()).figures).toEqual(FINAL_FIGURES)
    await expectOneCopyOfEach(kept)
  })

  it('shows its figures again before anything is sent', async () => {
    const kept = await demoWithSnapshot()
    await closeDuringStart(kept, { requestCount: 12 })
    const { latestUpdate, migrationRun, pause } = await openedDemo(kept, { requestCount: 0 })

    await migrationRun.reportState(await pause())

    expect(latestUpdate()).toMatchObject({
      phase: 'migration',
      state: { state: 'paused' },
      jobFigures: { totalCount: 498 },
    })
    expect(latestUpdate()).not.toMatchObject({ jobFigures: { migratedCount: 0 } })
  })

  it('opens at its result, which is the same', async () => {
    const kept = await demoWithSnapshot()
    const finishedDemo = await openedDemo(kept)
    await finishedDemo.start()
    const { report, stage } = await openedDemo(kept)

    expect(await stage()).toBe('result')
    expect(await report()).toEqual(await finishedDemo.report())
  })

  it('goes on with a retry as a retry', async () => {
    const problem = 'refused-item'
    const kept = await demoWithSnapshot()
    await (await openedDemo(kept, { problem })).start()
    const closedDemo = await openedDemo(kept, { problem, requestCount: 3 })
    await expect(closedDemo.retry()).rejects.toThrow(TAB_CLOSED)
    const { report, resume, stage } = await openedDemo(kept, { problem })
    expect(await stage()).toBe('migration')

    expect(await resume()).toEqual({ status: 'finished' })

    expect((await report()).figures).toEqual(FINAL_FIGURES)
  })

  it('is left as it is when a newer version saved it', async () => {
    const kept = await demoWithSnapshot()
    Object.assign(kept.jobStorage, { isSavedByNewerVersion: () => Promise.resolve(true) })

    expect(await (await openedDemo(kept)).stage()).toBe('newer-version')
  })
})

describe('the wait of a job that is opened again', () => {
  it('is the same when the quota is used up, and the quota does not end twice', async () => {
    const problem = 'quota'
    const kept = await demoWithSnapshot()
    const outcome = await (await openedDemo(kept, { problem })).start()
    const notBefore = kept.clock.now() + 60_000
    const { pause, resume } = await openedDemo(kept, { problem })

    expect(outcome).toEqual({ status: 'paused', pause: { state: 'quota-exhausted', notBefore } })
    expect(await pause()).toEqual({ state: 'quota-exhausted', notBefore })
    expect(await resume()).toEqual({ status: 'refused', notBefore })
    await kept.clock.sleep(60_000)
    expect(await resume()).toEqual({ status: 'finished' })
  })

  it('is kept when it was closed during a rate limit', async () => {
    const kept = await demoWithSnapshot()
    await kept.jobStorage.saveWait({ end: kept.clock.now() + 30_000, reason: 'rate-limit' })
    const { pause } = await openedDemo(kept)

    expect(await pause()).toEqual({
      state: 'paused-rate-limit',
      notBefore: kept.clock.now() + 30_000,
    })
    await kept.clock.sleep(30_000)
    expect(await pause()).toEqual({ state: 'paused' })
  })
})

describe('a migration when the browser cannot keep data', () => {
  it.each([
    'startPlaylistCreation',
    'saveDestinationPlaylistId',
    'saveAdditionProgress',
    'savePlaylistVerification',
    'markPlaylistProcessed',
    'saveSavingProgress',
    'saveCategoryResult',
    'saveJobSteps',
    'endRun',
  ] as const)('pauses, and then goes on without copying twice: %s', async (method) => {
    const kept = await demoWithSnapshot()
    const { resume, start } = await openedDemo(kept)
    const storageError = new StorageError(new Error('the disk is full'))
    vi.spyOn(kept.migrationStorage, method).mockRejectedValueOnce(storageError)

    expect(await start()).toEqual({ status: 'paused', pause: { state: 'paused-storage' } })
    expect(await resume()).toEqual({ status: 'finished' })

    await expectOneCopyOfEach(kept)
  })

  it('keeps a write of the demo that could not be stored at first', async () => {
    const kept = await demoWithSnapshot()
    const { resume, start } = await openedDemo(kept)
    const storageError = new StorageError(new Error('the disk is full'))
    vi.spyOn(kept.demoStorage, 'saveWrite').mockRejectedValueOnce(storageError)

    expect(await start()).toEqual({ status: 'paused', pause: { state: 'paused-storage' } })
    expect(await resume()).toEqual({ status: 'finished' })

    await expectOneCopyOfEach(kept)
    expect(await (await openedDemo(kept)).stage()).toBe('result')
  })

  it('keeps the figures on the page while it can neither read nor write', async () => {
    const kept = await demoWithSnapshot()
    const { latestUpdate, start, updates } = await openedDemo(kept)
    const storageError = new StorageError(new Error('the disk is full'))
    kept.clock.schedule(8000, () => {
      vi.spyOn(kept.migrationStorage, 'jobSteps').mockRejectedValue(storageError)
      vi.spyOn(kept.migrationStorage, 'saveJobSteps').mockRejectedValue(storageError)
    })

    await start()

    expect(latestUpdate()).toEqual({
      ...updates.at(-2),
      state: { state: 'paused-storage' },
      step: null,
    })
  })
})

describe('a demo problem after a reload', () => {
  it.each([
    'rate-limit-repeated',
    'quota-unknown',
    'connection',
    'forbidden',
    'sign-in',
    'error',
  ] as const)('does not strike the same job again: %s', async (problem) => {
    const kept = await demoWithSnapshot()
    expect(await (await openedDemo(kept, { problem })).start()).toMatchObject({ status: 'paused' })
    await kept.clock.sleep(2000)

    const { resume } = await openedDemo(kept, { problem })

    expect(await resume()).toEqual({ status: 'finished' })
  })

  it('strikes when it had not struck yet', async () => {
    const problem = 'quota-unknown'
    const kept = await demoWithSnapshot()
    await closeDuringStart(kept, { problem, requestCount: 4 })

    const { resume } = await openedDemo(kept, { problem })

    expect(await resume()).toMatchObject({ status: 'paused', pause: { state: 'quota-exhausted' } })
  })

  it('goes on when it lasts as long as the address names it', async () => {
    const problem = 'not-available'
    const kept = await demoWithSnapshot()
    await (await openedDemo(kept, { problem })).start()
    const { report, retry } = await openedDemo(kept, { problem })

    await retry()

    expect((await report()).figures).toMatchObject({ failedCount: 2 })
  })

  it('opens a job that had copied the item before the problem was chosen', async () => {
    const kept = await demoWithSnapshot()
    await (await openedDemo(kept)).start()

    const { stage } = await openedDemo(kept, { problem: 'refused-item' })

    expect(await stage()).toBe('result')
  })

  it('strikes a new job after the earlier one was discarded', async () => {
    const problem = 'quota-unknown'
    const kept = await demoWithSnapshot()
    const { demoSpotify, start } = await openedDemo(kept, { problem })
    await start()

    demoSpotify.startAfresh()
    Object.assign(kept, await demoWithSnapshot())
    const { start: startAgain } = await openedDemo(kept, { problem })

    expect(await kept.demoStorage.history()).toEqual(NO_HISTORY)
    expect(await startAgain()).toMatchObject({ status: 'paused' })
  })
})
