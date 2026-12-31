import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import { demoOtherAccount } from '../../src/fake/demo-other-account.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { InterruptingClock } from './interrupting-clock.ts'
import { InterruptingHttpClient } from './interrupting-http-client.ts'
import { outcomeLines } from './outcome-lines.ts'
import { RequestAllowance, SimulatedInterruption } from './request-allowance.ts'
import {
  engineHttpClients,
  type HttpClientByRole,
  type SimulatedEngine,
  simulatedEngine,
} from './simulated-engine.ts'
import { signInAgain, type SimulatedRun } from './simulated-run.ts'

export interface Interruptions {
  readonly lastRequestNumber: number
  readonly isDuringWait: boolean
}

const NO_INTERRUPTIONS: Interruptions = { lastRequestNumber: Infinity, isDuringWait: false }

export class SimulatedSnapshot {
  private readonly simulatedRun: SimulatedRun
  private readonly otherAccountRole: Role | undefined
  private readonly snapshotStorage = new MemorySnapshotStorage()

  constructor(simulatedRun: SimulatedRun, otherAccountRole?: Role) {
    this.simulatedRun = simulatedRun
    this.otherAccountRole = otherAccountRole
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
    return this.otherAccountRole === undefined
      ? this.takeWith(simulatedEngine(this.simulatedRun))
      : this.resumeAsOther(this.otherAccountRole)
  }

  result(): Promise<SourceSnapshot> {
    return sourceSnapshot(this.snapshotStorage)
  }

  private async resumeAsOther(role: Role): Promise<JobOutcome> {
    await signInAgain(this.simulatedRun, role, demoOtherAccount())
    const outcome = await this.takeWith(simulatedEngine(this.simulatedRun))
    if (outcome.status !== 'accounts-refused') {
      return outcome
    }
    outcomeLines(outcome).forEach(this.simulatedRun.print)
    await signInAgain(
      this.simulatedRun,
      role,
      role === 'SOURCE' ? demoAccount() : demoDestination(),
    )
    return this.takeWith(simulatedEngine(this.simulatedRun))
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
