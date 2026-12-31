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
import { InterruptingHttpClient, SimulatedInterruption } from './interrupting-http-client.ts'
import { engineHttpClient, type SimulatedRun } from './simulated-spotify.ts'

export class SimulatedSnapshot {
  private readonly simulatedRun: SimulatedRun
  private readonly snapshotStorage = new MemorySnapshotStorage()

  constructor(simulatedRun: SimulatedRun) {
    this.simulatedRun = simulatedRun
  }

  async take(lastRequestNumber = Infinity): Promise<JobOutcome> {
    const httpClient = this.freshHttpClient()
    try {
      return await this.takeWith(new InterruptingHttpClient(httpClient, lastRequestNumber))
    } catch (error) {
      if (!(error instanceof SimulatedInterruption)) {
        throw error
      }
      this.simulatedRun.print(`${error.message}: a fresh engine continues`)
      return this.takeWith(this.freshHttpClient())
    }
  }

  result(): Promise<SourceSnapshot> {
    return sourceSnapshot(this.snapshotStorage)
  }

  private freshHttpClient(): HttpClient {
    return engineHttpClient(this.simulatedRun)
  }

  private takeWith(httpClient: HttpClient): Promise<JobOutcome> {
    const sourceClient = new SourceClient(httpClient, demoAccount().accessToken)
    const { spotify, jobStorage } = this.simulatedRun
    const job = new PausableJob(jobStorage, spotify.clock)
    return job.run(() => takeSourceSnapshot(sourceClient, this.snapshotStorage))
  }
}
