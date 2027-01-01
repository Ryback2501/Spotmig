import { describe, expect, it, vi } from 'vitest'

import { StorageError } from '../src/engine/storage-error.ts'
import { NO_HISTORY } from '../src/fake/demo-storage.ts'
import { type StoredDemo, newStoredDemo } from './demo-parts.ts'
import { type DemoReload, demoWithSnapshot, openedDemo } from './reloaded-demo.ts'
import { FINAL_FIGURES } from './reviewed-demo.ts'

const TAB_CLOSED = 'the tab was closed'

async function closeDuringStart(storedDemo: StoredDemo, reload: DemoReload): Promise<void> {
  const demo = await openedDemo(storedDemo, reload)
  await expect(demo.start()).rejects.toThrow(TAB_CLOSED)
}

async function closeDuringResume(storedDemo: StoredDemo, reload: DemoReload): Promise<void> {
  const demo = await openedDemo(storedDemo, reload)
  await expect(demo.resume()).rejects.toThrow(TAB_CLOSED)
}

async function expectOneCopyOfEach(storedDemo: StoredDemo): Promise<void> {
  const { writes } = await storedDemo.demoStorage.history()
  expect(writes.filter(({ url }) => url.endsWith('/me/playlists'))).toHaveLength(3)
  const addedUris = writes
    .filter(({ url }) => url.endsWith('/items'))
    .flatMap(({ body }) => Reflect.get(Object(body), 'uris') as readonly string[])
  expect(addedUris).toHaveLength(265)
}

describe('a job that is opened again', () => {
  it('has no stage before the snapshot is started', async () => {
    const { stage } = await openedDemo(newStoredDemo())

    expect(await stage()).toBe('not-started')
  })

  it('goes on with its snapshot from where it was', async () => {
    const storedDemo = newStoredDemo()
    const closedDemo = await openedDemo(storedDemo, { requestCount: 8 })
    await expect(closedDemo.snapshotJob.run()).rejects.toThrow(TAB_CLOSED)
    const { latestUpdate, snapshotJob, stage, updates } = await openedDemo(storedDemo)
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
      const storedDemo = await demoWithSnapshot()
      await closeDuringStart(storedDemo, { requestCount })
      const { latestUpdate, resume, stage } = await openedDemo(storedDemo)
      expect(await stage()).toBe('migration')

      expect(await resume()).toEqual({ status: 'finished' })

      expect(latestUpdate()).toMatchObject({ jobFigures: FINAL_FIGURES })
      await expectOneCopyOfEach(storedDemo)
      expect(await stage()).toBe('result')
    },
  )

  it('ends with everything migrated after ten reloads', async () => {
    const storedDemo = await demoWithSnapshot()
    await closeDuringStart(storedDemo, { requestCount: 5 })
    for (const requestCount of [4, 5, 4, 5, 4, 5, 4, 5, 4]) {
      await closeDuringResume(storedDemo, { requestCount })
    }
    const { report, resume } = await openedDemo(storedDemo)

    expect(await resume()).toEqual({ status: 'finished' })

    expect((await report()).figures).toEqual(FINAL_FIGURES)
    await expectOneCopyOfEach(storedDemo)
  })

  it('shows its figures again before anything is sent', async () => {
    const storedDemo = await demoWithSnapshot()
    await closeDuringStart(storedDemo, { requestCount: 12 })
    const { latestUpdate, migrationRun, pause } = await openedDemo(storedDemo, { requestCount: 0 })

    await migrationRun.reportState(await pause())

    expect(latestUpdate()).toMatchObject({
      phase: 'migration',
      state: { state: 'paused' },
      jobFigures: { totalCount: 498 },
    })
    expect(latestUpdate()).not.toMatchObject({ jobFigures: { migratedCount: 0 } })
  })

  it('opens at its result, which is the same', async () => {
    const storedDemo = await demoWithSnapshot()
    const finishedDemo = await openedDemo(storedDemo)
    await finishedDemo.start()
    const { report, stage } = await openedDemo(storedDemo)

    expect(await stage()).toBe('result')
    expect(await report()).toEqual(await finishedDemo.report())
  })

  it('goes on with a retry as a retry', async () => {
    const problem = 'refused-item'
    const storedDemo = await demoWithSnapshot()
    await (await openedDemo(storedDemo, { problem })).start()
    const closedDemo = await openedDemo(storedDemo, { problem, requestCount: 3 })
    await expect(closedDemo.retry()).rejects.toThrow(TAB_CLOSED)
    const { report, resume, stage } = await openedDemo(storedDemo, { problem })
    expect(await stage()).toBe('migration')

    expect(await resume()).toEqual({ status: 'finished' })

    expect((await report()).figures).toEqual(FINAL_FIGURES)
  })

  it('is left as it is when a newer version saved it', async () => {
    const storedDemo = await demoWithSnapshot()
    Object.assign(storedDemo.jobStorage, { isSavedByNewerVersion: () => Promise.resolve(true) })

    expect(await (await openedDemo(storedDemo)).stage()).toBe('newer-version')
  })
})

describe('the wait of a job that is opened again', () => {
  it('is the same when the quota is used up, and the quota does not end twice', async () => {
    const problem = 'quota'
    const storedDemo = await demoWithSnapshot()
    const outcome = await (await openedDemo(storedDemo, { problem })).start()
    const notBefore = storedDemo.clock.now() + 60_000
    const { pause, resume } = await openedDemo(storedDemo, { problem })

    expect(outcome).toEqual({ status: 'paused', pause: { state: 'quota-exhausted', notBefore } })
    expect(await pause()).toEqual({ state: 'quota-exhausted', notBefore })
    expect(await resume()).toEqual({ status: 'refused', notBefore })
    await storedDemo.clock.sleep(60_000)
    expect(await resume()).toEqual({ status: 'finished' })
  })

  it('is kept when it was closed during a rate limit', async () => {
    const storedDemo = await demoWithSnapshot()
    await storedDemo.jobStorage.saveWait({
      end: storedDemo.clock.now() + 30_000,
      reason: 'rate-limit',
    })
    const { pause } = await openedDemo(storedDemo)

    expect(await pause()).toEqual({
      state: 'paused-rate-limit',
      notBefore: storedDemo.clock.now() + 30_000,
    })
    await storedDemo.clock.sleep(30_000)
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
    const storedDemo = await demoWithSnapshot()
    const { resume, start } = await openedDemo(storedDemo)
    const storageError = new StorageError(new Error('the disk is full'))
    vi.spyOn(storedDemo.migrationStorage, method).mockRejectedValueOnce(storageError)

    expect(await start()).toEqual({ status: 'paused', pause: { state: 'paused-storage' } })
    expect(await resume()).toEqual({ status: 'finished' })

    await expectOneCopyOfEach(storedDemo)
  })

  it('keeps a write of the demo that could not be stored at first', async () => {
    const storedDemo = await demoWithSnapshot()
    const { resume, start } = await openedDemo(storedDemo)
    const storageError = new StorageError(new Error('the disk is full'))
    vi.spyOn(storedDemo.demoStorage, 'saveWrite').mockRejectedValueOnce(storageError)

    expect(await start()).toEqual({ status: 'paused', pause: { state: 'paused-storage' } })
    expect(await resume()).toEqual({ status: 'finished' })

    await expectOneCopyOfEach(storedDemo)
    expect(await (await openedDemo(storedDemo)).stage()).toBe('result')
  })

  it('keeps the figures on the page while it can neither read nor write', async () => {
    const storedDemo = await demoWithSnapshot()
    const { latestUpdate, start, updates } = await openedDemo(storedDemo)
    const storageError = new StorageError(new Error('the disk is full'))
    storedDemo.clock.schedule(8000, () => {
      vi.spyOn(storedDemo.migrationStorage, 'jobSteps').mockRejectedValue(storageError)
      vi.spyOn(storedDemo.migrationStorage, 'saveJobSteps').mockRejectedValue(storageError)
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
    const storedDemo = await demoWithSnapshot()
    expect(await (await openedDemo(storedDemo, { problem })).start()).toMatchObject({
      status: 'paused',
    })
    await storedDemo.clock.sleep(2000)

    const { resume } = await openedDemo(storedDemo, { problem })

    expect(await resume()).toEqual({ status: 'finished' })
  })

  it('strikes when it had not struck yet', async () => {
    const problem = 'quota-unknown'
    const storedDemo = await demoWithSnapshot()
    await closeDuringStart(storedDemo, { problem, requestCount: 4 })

    const { resume } = await openedDemo(storedDemo, { problem })

    expect(await resume()).toMatchObject({ status: 'paused', pause: { state: 'quota-exhausted' } })
  })

  it('goes on when it lasts as long as the address names it', async () => {
    const problem = 'not-available'
    const storedDemo = await demoWithSnapshot()
    await (await openedDemo(storedDemo, { problem })).start()
    const { report, retry } = await openedDemo(storedDemo, { problem })

    await retry()

    expect((await report()).figures).toMatchObject({ failedCount: 2 })
  })

  it('opens a job that had copied the item before the problem was chosen', async () => {
    const storedDemo = await demoWithSnapshot()
    await (await openedDemo(storedDemo)).start()

    const { stage } = await openedDemo(storedDemo, { problem: 'refused-item' })

    expect(await stage()).toBe('result')
  })

  it('strikes a new job after the earlier one was discarded', async () => {
    const problem = 'quota-unknown'
    const storedDemo = await demoWithSnapshot()
    const { demoSpotify, start } = await openedDemo(storedDemo, { problem })
    await start()

    demoSpotify.startAfresh()
    Object.assign(storedDemo, await demoWithSnapshot())
    const { start: startAgain } = await openedDemo(storedDemo, { problem })

    expect(await storedDemo.demoStorage.history()).toEqual(NO_HISTORY)
    expect(await startAgain()).toMatchObject({ status: 'paused' })
  })
})
