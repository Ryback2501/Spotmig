import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import type { JobProgress } from '../../src/engine/reported-job.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import { demoOtherAccount } from '../../src/fake/demo-other-account.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import { UserPause } from '../../src/spotify/user-pause.ts'
import { SimulatedInterruption } from './interruption-point.ts'
import { outcomeLines } from './outcome-lines.ts'
import { type SimulatedEngine, simulatedEngine } from './simulated-engine.ts'
import { signInAgain, type SimulatedRun } from './simulated-run.ts'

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
  private userPause = new UserPause()

  constructor(simulatedRun: SimulatedRun, resumeOptions: ResumeOptions = {}) {
    this.simulatedRun = simulatedRun
    this.resumeOptions = resumeOptions
  }

  async run(work: JobWork): Promise<JobOutcome> {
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

  private canResume(outcome: JobOutcome): boolean {
    if (outcome.status !== 'paused' || outcome.pause.state === 'waiting-for-choice') {
      return false
    }
    const { resumeAfterSeconds, resumesAfterUserPause = false } = this.resumeOptions
    return outcome.pause.state === 'paused'
      ? resumesAfterUserPause
      : resumeAfterSeconds !== undefined
  }

  private async runWithFreshEngine(work: JobWork): Promise<JobOutcome> {
    try {
      return await work.attempt(
        simulatedEngine(this.simulatedRun, this.userPause, work.jobProgress),
      )
    } catch (error) {
      if (!(error instanceof SimulatedInterruption)) {
        throw error
      }
      this.simulatedRun.print(`${error.message}: a fresh engine continues`)
      work.whileInterrupted?.()
      return this.resume(work)
    }
  }

  private resume(work: JobWork): Promise<JobOutcome> {
    const { otherAccountRole } = this.resumeOptions
    this.userPause = new UserPause()
    return otherAccountRole === undefined
      ? this.runWithFreshEngine(work)
      : this.resumeAsOther(otherAccountRole, work)
  }

  private async resumeAsOther(role: Role, work: JobWork): Promise<JobOutcome> {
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
