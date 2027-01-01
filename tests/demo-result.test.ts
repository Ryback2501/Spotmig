import { describe, expect, it } from 'vitest'

import { jsonFileText } from '../src/engine/json-file.ts'
import { FINAL_FIGURES, reviewedDemo } from './reviewed-demo.ts'

const FAILED_TRACK = { position: 57, itemName: 'Hollow Carnival', reason: 'rejected-by-spotify' }
const LOCAL_FILE = { position: 120, itemName: 'Kitchen Recording', reason: 'local-file' }
const UNAVAILABLE_ENTRY = { position: 200, itemName: null, reason: 'unavailable' }
const COUNTRY_REASON = 'not-available-in-destination-country'
const FAILED_EPISODES = [
  { position: 0, itemName: 'Episode 1: Midnight Highway', reason: COUNTRY_REASON },
  { position: 1, itemName: 'Episode 2: Golden River', reason: COUNTRY_REASON },
]

async function finishedDemo(problem: 'regional' | 'refused-item' | 'not-available' | null) {
  const demo = await reviewedDemo(problem)
  expect(await demo.run()).toEqual({ status: 'finished' })
  return demo
}

describe('the report of a demo migration', () => {
  it('has the final figures, what was skipped, and a check where every entry matches', async () => {
    const { report } = await finishedDemo(null)

    const finalReport = await report()

    expect(finalReport).toMatchObject({
      figures: FINAL_FIGURES,
      playlists: [
        {
          name: 'Road trip',
          verification: { matchCount: 248, regionalCount: 0 },
          unmigratedItems: [LOCAL_FILE, UNAVAILABLE_ENTRY],
        },
        { name: 'Short list', verification: { matchCount: 5, regionalCount: 0 } },
        { name: 'Focus', verification: { matchCount: 12, regionalCount: 0 } },
      ],
      canRetry: false,
    })
    expect(jsonFileText(finalReport)).not.toContain('fake-token-')
  })

  it('counts three regional versions with the problem "regional", and nothing failed', async () => {
    const { report } = await finishedDemo('regional')

    expect(await report()).toMatchObject({
      figures: FINAL_FIGURES,
      playlists: [
        { name: 'Road trip', verification: { matchCount: 245, regionalCount: 3 } },
        { name: 'Short list', verification: { matchCount: 5, regionalCount: 0 } },
        { name: 'Focus', verification: { matchCount: 12, regionalCount: 0 } },
      ],
      canRetry: false,
    })
  })
})

describe('the demo problem "refused-item"', () => {
  it('refuses one track until it is retried', async () => {
    const { demoSpotify, latestUpdate, migrationUpdates, report, retry } =
      await finishedDemo('refused-item')
    expect(await report()).toMatchObject({
      figures: { migratedCount: 494, skippedCount: 3, failedCount: 1, totalCount: 498 },
      playlists: [
        { unmigratedItems: [FAILED_TRACK, LOCAL_FILE, UNAVAILABLE_ENTRY] },
        { name: 'Short list' },
        { name: 'Focus' },
      ],
      canRetry: true,
    })
    const earlierUpdateCount = migrationUpdates().length
    demoSpotify.acceptRefusedItems()

    expect(await retry()).toEqual({ status: 'finished' })

    expect(migrationUpdates()[earlierUpdateCount]).toMatchObject({
      state: { state: 'running' },
      jobFigures: { migratedCount: 494, failedCount: 1 },
    })
    expect(latestUpdate()).toMatchObject({
      state: { state: 'finished' },
      jobFigures: FINAL_FIGURES,
    })
    expect(await report()).toMatchObject({
      figures: FINAL_FIGURES,
      playlists: [
        {
          verification: { matchCount: 248, regionalCount: 0 },
          unmigratedItems: [LOCAL_FILE, UNAVAILABLE_ENTRY],
        },
        { name: 'Short list' },
        { name: 'Focus' },
      ],
      canRetry: false,
    })
  })

  it('still refuses the track after a resume has ended the other problems', async () => {
    const { demoSpotify, report, run } = await reviewedDemo('refused-item')
    demoSpotify.endProblem()

    await run()

    expect(await report()).toMatchObject({ figures: { failedCount: 1 } })
  })

  it('goes on with the retry after a pause in the middle of it', async () => {
    const { clock, demoSpotify, migrationRun, report, resume, retry } =
      await finishedDemo('refused-item')
    demoSpotify.acceptRefusedItems()
    clock.schedule(1500, () => {
      migrationRun.pause()
    })

    expect(await retry()).toEqual({ status: 'paused', pause: { state: 'paused' } })
    expect(await resume()).toEqual({ status: 'finished' })

    expect(await report()).toMatchObject({ figures: FINAL_FIGURES, canRetry: false })
  })
})

describe('the demo problem "not-available"', () => {
  it('leaves two episodes out of DESTINATION, also after a retry', async () => {
    const { demoSpotify, report, retry } = await finishedDemo('not-available')
    const expectedReport = {
      figures: { migratedCount: 493, skippedCount: 3, failedCount: 2, totalCount: 498 },
      canRetry: true,
    }
    const firstReport = await report()
    expect(firstReport).toMatchObject(expectedReport)
    expect(firstReport.categories.find(({ name }) => name === 'episodes')).toMatchObject({
      unmigratedItems: FAILED_EPISODES,
    })
    demoSpotify.acceptRefusedItems()

    expect(await retry()).toEqual({ status: 'finished' })

    const secondReport = await report()
    expect(secondReport).toMatchObject(expectedReport)
    expect(secondReport.categories.find(({ name }) => name === 'episodes')).toMatchObject({
      unmigratedItems: FAILED_EPISODES,
    })
  })
})
