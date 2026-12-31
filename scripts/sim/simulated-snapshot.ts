import { type JobOutcome, PausableJob } from '../../src/engine/pausable-job.ts'
import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { SourceClient } from '../../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { InterruptingClock } from './interrupting-clock.ts'
import { InterruptingHttpClient, SimulatedInterruption } from './interrupting-http-client.ts'
import { engineHttpClient, type SimulatedRun } from './simulated-spotify.ts'

export interface Interruptions {
  readonly lastRequestNumber: number
  readonly isDuringWait: boolean
}

const NO_INTERRUPTIONS: Interruptions = { lastRequestNumber: Infinity, isDuringWait: false }

export class SimulatedSnapshot {
  private readonly simulatedRun: SimulatedRun
  private readonly snapshotStorage = new MemorySnapshotStorage()

  constructor(simulatedRun: SimulatedRun) {
    this.simulatedRun = simulatedRun
  }

  async take(interruptions = NO_INTERRUPTIONS): Promise<JobOutcome> {
    try {
      return await this.takeWith(this.interruptedHttpClient(interruptions))
    } catch (error) {
      if (!(error instanceof SimulatedInterruption)) {
        throw error
      }
      this.simulatedRun.print(`${error.message}: a fresh engine continues`)
      return this.takeWith(engineHttpClient(this.simulatedRun))
    }
  }

  result(): Promise<SourceSnapshot> {
    return sourceSnapshot(this.snapshotStorage)
  }

  private interruptedHttpClient({ lastRequestNumber, isDuringWait }: Interruptions): HttpClient {
    const { clock } = this.simulatedRun.spotify
    const waitClock = isDuringWait ? new InterruptingClock(clock) : clock
    const httpClient = engineHttpClient(this.simulatedRun, waitClock)
    return new InterruptingHttpClient(httpClient, lastRequestNumber)
  }

  private takeWith(httpClient: HttpClient): Promise<JobOutcome> {
    const sourceClient = new SourceClient(httpClient, demoAccount().accessToken)
    const { spotify, jobStorage } = this.simulatedRun
    const pausableJob = new PausableJob(jobStorage, spotify.clock)
    return pausableJob.run(() => takeSourceSnapshot(sourceClient, this.snapshotStorage))
  }
}
