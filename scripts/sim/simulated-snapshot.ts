import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { InterruptingClock } from './interrupting-clock.ts'
import { InterruptingHttpClient } from './interrupting-http-client.ts'
import { RequestAllowance, SimulatedInterruption } from './request-allowance.ts'
import {
  engineHttpClients,
  type HttpClientByRole,
  type SimulatedEngine,
  simulatedEngine,
} from './simulated-engine.ts'
import type { SimulatedRun } from './simulated-run.ts'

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
    const httpClientByRole = this.interruptedHttpClients(interruptions)
    try {
      return await this.takeWith(simulatedEngine(this.simulatedRun, httpClientByRole))
    } catch (error) {
      if (!(error instanceof SimulatedInterruption)) {
        throw error
      }
      this.simulatedRun.print(`${error.message}: a fresh engine continues`)
      return this.resume()
    }
  }

  resume(): Promise<JobOutcome> {
    return this.takeWith(simulatedEngine(this.simulatedRun))
  }

  result(): Promise<SourceSnapshot> {
    return sourceSnapshot(this.snapshotStorage)
  }

  private interruptedHttpClients({
    lastRequestNumber,
    isDuringWait,
  }: Interruptions): HttpClientByRole {
    const { clock } = this.simulatedRun.spotify
    const waitClock = isDuringWait ? new InterruptingClock(clock) : clock
    const { SOURCE, DESTINATION } = engineHttpClients(this.simulatedRun, waitClock)
    const requestAllowance = new RequestAllowance(lastRequestNumber)
    return {
      SOURCE: new InterruptingHttpClient(SOURCE, requestAllowance),
      DESTINATION: new InterruptingHttpClient(DESTINATION, requestAllowance),
    }
  }

  private takeWith({ sourceClient, pausableJob }: SimulatedEngine): Promise<JobOutcome> {
    return pausableJob.run(({ SOURCE }) =>
      takeSourceSnapshot(sourceClient, this.snapshotStorage, SOURCE),
    )
  }
}
