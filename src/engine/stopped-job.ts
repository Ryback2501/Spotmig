import type { AccountProfile } from '../spotify/account-ids.ts'
import type { Clock } from '../spotify/clock.ts'
import { type SignInFailure, signInFailure, type SignInResult } from '../spotify/sign-in-failure.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { AccountConnections } from './account-connections.ts'
import { allRoles, type JobPause } from './job-pause.ts'
import { storedPause } from './job-stage.ts'
import type { JobStorage } from './job-storage.ts'

export interface DifferentAccount {
  readonly reason: 'different-account'
  readonly role: Role
  readonly jobAccount: AccountProfile
  readonly usedAccount: AccountProfile
}

export type SignInNotice = DifferentAccount | { readonly reason: SignInFailure }

export interface StopCheck {
  readonly pause: JobPause
  readonly notices: readonly SignInNotice[]
  readonly goesOn: boolean
}

interface StopPause {
  readonly pause: JobPause
  readonly wasOnlyMissingOne: boolean
}

export class StoppedJob {
  private readonly jobStorage: JobStorage
  private readonly accountConnections: AccountConnections
  private readonly clock: Clock

  constructor(jobStorage: JobStorage, accountConnections: AccountConnections, clock: Clock) {
    this.jobStorage = jobStorage
    this.accountConnections = accountConnections
    this.clock = clock
  }

  async check(result: SignInResult | null): Promise<StopCheck> {
    const notices = [...failureNotices(result), ...(await this.accountNotices())]
    const { pause, wasOnlyMissingOne } = await this.stopPause()
    const goesOn = result === 'signed-in' && notices.length === 0 && wasOnlyMissingOne
    return { pause, notices, goesOn }
  }

  private async accountNotices(): Promise<readonly SignInNotice[]> {
    const jobAccountByRole = await this.jobStorage.accountProfileByRole()
    if (jobAccountByRole === null) {
      return []
    }
    const sourceNotice = await this.accountNotice('SOURCE', jobAccountByRole.SOURCE)
    const destinationNotice = await this.accountNotice('DESTINATION', jobAccountByRole.DESTINATION)
    return [sourceNotice, destinationNotice].filter((notice) => notice !== null)
  }

  private async accountNotice(
    role: Role,
    jobAccount: AccountProfile,
  ): Promise<SignInNotice | null> {
    try {
      const usedAccount = await this.accountConnections.signOutOtherAccount(role, jobAccount)
      return usedAccount === null
        ? null
        : { reason: 'different-account', role, jobAccount, usedAccount }
    } catch (error) {
      const failure = signInFailure(error)
      if (failure === null) {
        throw error
      }
      return { reason: failure }
    }
  }

  private async stopPause(): Promise<StopPause> {
    const missingRoles = await this.accountConnections.missingRoles()
    const pause = await storedPause(this.jobStorage, this.clock.now())
    const neededRoles = pause.state === 'sign-in-needed' ? pause.roles : []
    const everNeededRoles = allRoles(neededRoles, missingRoles)
    if (neededRoles.length > 0 && everNeededRoles.length > neededRoles.length) {
      await this.jobStorage.savePause({ state: 'sign-in-needed', roles: everNeededRoles })
    }
    if (missingRoles.length > 0) {
      return { pause: { state: 'sign-in-needed', roles: missingRoles }, wasOnlyMissingOne: false }
    }
    return pause.state === 'sign-in-needed'
      ? { pause: { state: 'paused' }, wasOnlyMissingOne: everNeededRoles.length === 1 }
      : { pause, wasOnlyMissingOne: false }
  }
}

function failureNotices(result: SignInResult | null): readonly SignInNotice[] {
  return result === null || result === 'signed-in' ? [] : [{ reason: result }]
}
