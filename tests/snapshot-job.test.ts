import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { snapshotFileName, snapshotFileText } from '../src/engine/snapshot-file.ts'
import { ACCESS_TOKEN_LIFETIME_SECONDS } from '../src/fake/fake-tokens.ts'
import { demoParts } from './demo-parts.ts'

let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'snapshot-job-'))
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

async function connectedParts() {
  const parts = demoParts()
  await parts.accountConnections.connect('SOURCE')
  await parts.accountConnections.connect('DESTINATION')
  return parts
}

describe('SnapshotJob', () => {
  it('takes the same snapshot as the simulator, with a response every 600 ms', async () => {
    const { clock, snapshotJob, updates } = await connectedParts()
    const startTime = clock.now()

    expect(await snapshotJob.run()).toEqual({ status: 'finished' })

    const file = join(folder, 'snapshot.json')
    await simulationReport(['snapshot', '--export', file])
    expect(snapshotFileText(await snapshotJob.snapshot())).toBe(readFileSync(file, 'utf8'))
    expect(clock.now() - startTime).toBe(12_600)
    expect(updates.at(-1)).toMatchObject({ state: { state: 'finished' }, totalCount: 9 })
  })

  it('goes on when the access tokens have expired', async () => {
    const { clock, snapshotJob } = await connectedParts()
    await clock.sleep(ACCESS_TOKEN_LIFETIME_SECONDS * 1000)

    expect(await snapshotJob.run()).toEqual({ status: 'finished' })
  })
})

describe('snapshotFileName', () => {
  it('has the local date', () => {
    expect(snapshotFileName(new Date(2027, 0, 5, 23, 59))).toBe('spotmig-snapshot-2027-01-05.json')
  })
})
