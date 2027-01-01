import type { AccountProfile } from '../spotify/account-ids.ts'
import type { Clock } from '../spotify/clock.ts'
import { type SignInFailure, signInFailure, type SignInResult } from '../spotify/sign-in-failure.ts'
import type { Role } from '../spotify/spotify-request.ts'
import { type AccountConnections, isTemporary } from './account-connections.ts'
import { combinedRoles, type JobPause } from './job-pause.ts'
import { storedPause } from './job-stage.ts'
import type { JobStorage } from './job-storage.ts'

interface DifferentAccount {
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

export class StoppedJob {
  private readonly jobStorage: JobStorage
  private readonly accountConnections: AccountConnections
  private readonly clock: Clock

  constructor(jobStorage: JobStorage, accountConnections: AccountConnections, clock: Clock) {
    this.jobStorage = jobStorage
    this.accountConnections = accountConnections
    this.clock = clock
  }

  async checkAndStore(result: SignInResult | null): Promise<StopCheck> {
    const notices = [...failureNotices(result), ...(await this.signOutOtherAccounts())]
    const missingRoles = await this.accountConnections.missingRoles()
    const pause = await storedPause(this.jobStorage, this.clock.now())
    const neededRoles =
      pause.state === 'sign-in-needed' ? combinedRoles(pause.roles, missingRoles) : []
    if (neededRoles.length > 0) {
      await this.jobStorage.savePause({ state: 'sign-in-needed', roles: neededRoles })
    }
    const wasOnlyMissingOne = missingRoles.length === 0 && neededRoles.length === 1
    return {
      pause: shownPause(pause, missingRoles),
      notices,
      goesOn: result === 'signed-in' && notices.length === 0 && wasOnlyMissingOne,
    }
  }

  private async signOutOtherAccounts(): Promise<readonly SignInNotice[]> {
    const jobAccountByRole = await this.jobStorage.accountProfileByRole()
    if (jobAccountByRole === null || (await this.hasToWait())) {
      return []
    }
    const { SOURCE: jobSource, DESTINATION: jobDestination } = jobAccountByRole
    const sourceNotice = await this.signOutOtherAccount('SOURCE', jobSource)
    const destinationNotice = await this.signOutOtherAccount('DESTINATION', jobDestination)
    return [sourceNotice, destinationNotice].filter((notice) => notice !== null)
  }

  private async hasToWait(): Promise<boolean> {
    const wait = await this.jobStorage.wait()
    return wait !== null && this.clock.now() < wait.end
  }

  private async signOutOtherAccount(
    role: Role,
    jobAccount: AccountProfile,
  ): Promise<SignInNotice | null> {
    try {
      const usedAccount = await this.accountConnections.signOutOtherAccount(role, jobAccount)
      return usedAccount === null
        ? null
        : { reason: 'different-account', role, jobAccount, usedAccount }
    } catch (error) {
      if (isTemporary(error)) {
        return null
      }
      const failure = signInFailure(error)
      if (failure === null) {
        throw error
      }
      return { reason: failure }
    }
  }
}

function shownPause(pause: JobPause, missingRoles: readonly Role[]): JobPause {
  if (missingRoles.length > 0) {
    return { state: 'sign-in-needed', roles: missingRoles }
  }
  return pause.state === 'sign-in-needed' ? { state: 'paused' } : pause
}

function failureNotices(result: SignInResult | null): readonly SignInNotice[] {
  return result === null || result === 'signed-in' ? [] : [{ reason: result }]
}
