import { type AccountIdsReader, type AccountProfile, missingRoles } from '../spotify/account-ids.ts'
import type { Clock } from '../spotify/clock.ts'
import { type HttpResponse, NetworkError } from '../spotify/http-client.ts'
import { retryAfterMilliseconds, saysQuotaExhausted, saysRateLimit } from '../spotify/rate-limit.ts'
import { type SignInFailure, signInFailure, type SignInResult } from '../spotify/sign-in-failure.ts'
import { type Role, SpotifyRequestError } from '../spotify/spotify-request.ts'
import { combinedRoles, type JobPause } from './job-pause.ts'
import { storedPause } from './job-stage.ts'
import { resumeTime } from './job-state.ts'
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
  private readonly accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>
  private readonly clock: Clock

  constructor(
    jobStorage: JobStorage,
    accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>,
    clock: Clock,
  ) {
    this.jobStorage = jobStorage
    this.accountIdsReaderByRole = accountIdsReaderByRole
    this.clock = clock
  }

  async checkAndStore(result: SignInResult | null): Promise<StopCheck> {
    const notices = [...failureNotices(result), ...(await this.signOutOtherAccounts())]
    const rolesToSignIn = await missingRoles(this.accountIdsReaderByRole)
    const pause = await storedPause(this.jobStorage, this.clock.now())
    const neededRoles = await this.storeNeededRoles(pause, rolesToSignIn)
    const wasOnlyMissingOne = rolesToSignIn.length === 0 && neededRoles.length === 1
    return {
      pause: shownPause(pause, rolesToSignIn),
      notices,
      goesOn: result === 'signed-in' && notices.length === 0 && wasOnlyMissingOne,
    }
  }

  private async storeNeededRoles(
    pause: JobPause,
    rolesToSignIn: readonly Role[],
  ): Promise<readonly Role[]> {
    if (pause.state !== 'sign-in-needed') {
      return []
    }
    const neededRoles = combinedRoles(pause.roles, rolesToSignIn)
    if (neededRoles.length > pause.roles.length) {
      await this.jobStorage.savePause({ state: 'sign-in-needed', roles: neededRoles })
    }
    return neededRoles
  }

  private async signOutOtherAccounts(): Promise<readonly SignInNotice[]> {
    const jobAccountByRole = await this.jobStorage.accountProfileByRole()
    if (jobAccountByRole === null) {
      return []
    }
    const { SOURCE: jobSource, DESTINATION: jobDestination } = jobAccountByRole
    const sourceNotice = await this.signOutOtherAccount('SOURCE', jobSource)
    const destinationNotice = await this.signOutOtherAccount('DESTINATION', jobDestination)
    return [sourceNotice, destinationNotice].filter((notice) => notice !== null)
  }

  private async signOutOtherAccount(
    role: Role,
    jobAccount: AccountProfile,
  ): Promise<SignInNotice | null> {
    const accountIdsReader = this.accountIdsReaderByRole[role]
    if (!(await accountIdsReader.isSignedIn()) || (await this.hasToWait())) {
      return null
    }
    try {
      const usedAccount = await accountIdsReader.knownOrReadProfile()
      if (usedAccount.accountIds.accountId === jobAccount.accountIds.accountId) {
        return null
      }
      await accountIdsReader.signOut()
      return { reason: 'different-account', role, jobAccount, usedAccount }
    } catch (error) {
      return this.handleFailedCheck(error, accountIdsReader)
    }
  }

  private async hasToWait(): Promise<boolean> {
    const wait = await this.jobStorage.wait()
    const pause = await this.jobStorage.pause()
    const notBefore = pause === null ? null : resumeTime(pause)
    return this.clock.now() < Math.max(wait?.end ?? 0, notBefore ?? 0)
  }

  private async handleFailedCheck(
    error: unknown,
    accountIdsReader: AccountIdsReader,
  ): Promise<SignInNotice | null> {
    if (error instanceof NetworkError) {
      return null
    }
    if (!(error instanceof SpotifyRequestError)) {
      throw error
    }
    if (signInFailure(error) === 'account-not-allowed') {
      await accountIdsReader.signOut()
      return { reason: 'account-not-allowed' }
    }
    await this.storeWait(error.response)
    return null
  }

  private async storeWait(response: HttpResponse): Promise<void> {
    const requestedWait = retryAfterMilliseconds(response)
    if (saysRateLimit(response) && !saysQuotaExhausted(response) && requestedWait !== null) {
      const end = this.clock.now() + requestedWait
      await this.jobStorage.saveWait({ end, reason: 'rate-limit' })
    }
  }
}

function shownPause(pause: JobPause, rolesToSignIn: readonly Role[]): JobPause {
  if (rolesToSignIn.length > 0) {
    return { state: 'sign-in-needed', roles: rolesToSignIn }
  }
  return pause.state === 'sign-in-needed' ? { state: 'paused' } : pause
}

function failureNotices(result: SignInResult | null): readonly SignInNotice[] {
  return result === null || result === 'signed-in' ? [] : [{ reason: result }]
}
