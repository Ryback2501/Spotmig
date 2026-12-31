import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import type { JobProgress } from '../../src/engine/reported-job.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import { demoOtherAccount } from '../../src/fake/demo-other-account.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import { UserPause } from '../../src/spotify/user-pause.ts'
import { SimulatedInterruption } from './interruption-point.ts'
import { outcomeLines, type SimulatedOutcome } from './outcome-lines.ts'
import { type SimulatedEngine, simulatedEngine } from './simulated-engine.ts'
import { printRecords, signInAgain, type SimulatedRun } from './simulated-run.ts'
import type { StoredJobOptions } from './storage-options.ts'

export interface ResumeOptions {
  readonly resumeAfterSeconds?: number | undefined
  readonly resumesAfterUserPause?: boolean
  readonly otherAccountRole?: Role | undefined
}

export interface JobWork {
  readonly jobProgress: JobProgress
  attempt(engine: SimulatedEngine): Promise<JobOutcome>
  whileInterrupted?(): void
}

export class SimulatedJob {
  private readonly simulatedRun: SimulatedRun
  private readonly resumeOptions: ResumeOptions
  private readonly storedJobOptions: StoredJobOptions | undefined
  private userPause = new UserPause()

  constructor(
    simulatedRun: SimulatedRun,
    resumeOptions: ResumeOptions = {},
    storedJobOptions?: StoredJobOptions,
  ) {
    this.simulatedRun = simulatedRun
    this.resumeOptions = resumeOptions
    this.storedJobOptions = storedJobOptions
  }

  async run(work: JobWork): Promise<SimulatedOutcome> {
    const outcome = await this.runWithFreshEngine(work)
    if (!this.canResume(outcome)) {
      return outcome
    }
    const { spotify, print } = this.simulatedRun
    const { resumeAfterSeconds = 0 } = this.resumeOptions
    outcomeLines(outcome).forEach(print)
    await spotify.clock.sleep(resumeAfterSeconds * 1000)
    return this.resume(work)
  }

  private canResume(outcome: SimulatedOutcome): boolean {
    if (outcome.status !== 'paused' || outcome.pause.state === 'waiting-for-choice') {
      return false
    }
    const { resumeAfterSeconds, resumesAfterUserPause = false } = this.resumeOptions
    return outcome.pause.state === 'paused'
      ? resumesAfterUserPause
      : resumeAfterSeconds !== undefined
  }

  private async runWithFreshEngine(work: JobWork): Promise<SimulatedOutcome> {
    try {
      return await work.attempt(
        simulatedEngine(this.simulatedRun, this.userPause, work.jobProgress),
      )
    } catch (error) {
      if (!(error instanceof SimulatedInterruption)) {
        throw error
      }
      return this.storedJobOptions?.discardsJob === true
        ? this.discard(error)
        : this.continueInterrupted(work, error)
    }
  }

  private async discard({ message }: SimulatedInterruption): Promise<SimulatedOutcome> {
    const { print, jobStorages } = this.simulatedRun
    print(`${message}: the job is discarded`)
    await jobStorages.simulatedDatabase?.jobDatabase.discardJob()
    await this.dumpStorage()
    return { status: 'discarded' }
  }

  private async continueInterrupted(
    work: JobWork,
    { message }: SimulatedInterruption,
  ): Promise<SimulatedOutcome> {
    this.simulatedRun.print(`${message}: a fresh engine continues`)
    await this.dumpStorage()
    work.whileInterrupted?.()
    return this.resume(work)
  }

  private async dumpStorage(): Promise<void> {
    if (this.storedJobOptions?.dumpsStorage === true) {
      await printRecords(this.simulatedRun)
    }
  }

  private resume(work: JobWork): Promise<SimulatedOutcome> {
    const { otherAccountRole } = this.resumeOptions
    this.userPause = new UserPause()
    return otherAccountRole === undefined
      ? this.runWithFreshEngine(work)
      : this.resumeAsOther(otherAccountRole, work)
  }

  private async resumeAsOther(role: Role, work: JobWork): Promise<SimulatedOutcome> {
    await signInAgain(this.simulatedRun, role, demoOtherAccount())
    const outcome = await this.runWithFreshEngine(work)
    if (outcome.status !== 'accounts-refused') {
      return outcome
    }
    outcomeLines(outcome).forEach(this.simulatedRun.print)
    const rightAccount = role === 'SOURCE' ? demoAccount() : demoDestination()
    await signInAgain(this.simulatedRun, role, rightAccount)
    return this.runWithFreshEngine(work)
  }
}
