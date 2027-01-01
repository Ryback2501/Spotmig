import { FetchFormClient } from './browser/fetch-form-client.ts'
import { FetchHttpClient } from './browser/fetch-http-client.ts'
import { PageVisibility } from './browser/page-visibility.ts'
import type { RunningJobs } from './browser/running-jobs.ts'
import { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import { StoragePersistence } from './browser/storage-persistence.ts'
import type { SpotifyAccess } from './browser-job.ts'
import { isJobStored } from './engine/job-stage.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { JobFlow } from './job-flow.ts'
import { loopbackPageAddress, redirectUri } from './page-address.ts'
import { SingleTabDatabaseOpener } from './single-tab-database-opener.ts'
import { RedirectSignIn } from './spotify/redirect-sign-in.ts'
import type { SignInAttempt } from './spotify/sign-in-attempt.ts'
import { SignInError, signInResult } from './spotify/sign-in-failure.ts'
import {
  addressWithoutSignIn,
  refusedSignInError,
  type SignInReturn,
  signInReturn,
} from './spotify/sign-in-return.ts'
import { SystemClock } from './spotify/system-clock.ts'
import { IndexedDbJobStorage } from './storage/indexed-db-job-storage.ts'
import { DATABASE_NAME } from './storage/job-database.ts'
import { LocalTextStorage } from './storage/local-text-storage.ts'
import { SessionValueStorage } from './storage/session-value-storage.ts'
import { SessionTokenStorage } from './storage/session-token-storage.ts'
import type { Page } from './ui/page.ts'
import { setupScreen } from './ui/setup-screen.ts'
import { connectingScreen, localhostScreen } from './ui/text-screens.ts'

const REQUEST_GAP_MILLISECONDS = 100

class App {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly runningJobs: RunningJobs
  private readonly databaseOpener: SingleTabDatabaseOpener
  private readonly clientIdStorage = new LocalTextStorage('spotmig:client-id', () => localStorage)
  private readonly attemptStorage = new SessionValueStorage<SignInAttempt>(
    'spotmig:sign-in',
    sessionStorage,
  )
  private readonly tokenStorageByRole = {
    SOURCE: new SessionTokenStorage('SOURCE', sessionStorage),
    DESTINATION: new SessionTokenStorage('DESTINATION', sessionStorage),
  }
  private readonly signInsClientIdStorage = new SessionValueStorage<string>(
    'spotmig:sign-ins-client-id',
    sessionStorage,
  )
  private readonly pageVisibility = new PageVisibility(document)
  private readonly changeClientId = (): void => {
    this.page.reportFailure(this.showSetup())
  }
  private clientId = this.signInsClientIdStorage.value() ?? this.clientIdStorage.text()

  constructor(page: Page, pageLanguage: PageLanguage, runningJobs: RunningJobs) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.runningJobs = runningJobs
    this.databaseOpener = new SingleTabDatabaseOpener(page, pageLanguage, {
      databaseName: DATABASE_NAME,
      locks: 'locks' in navigator ? navigator.locks : null,
      indexedDbEnvironment: window,
    })
  }

  async start(spotifyReturn: SignInReturn | null): Promise<void> {
    const isJobStored = await this.isJobStored()
    if (spotifyReturn !== null) {
      this.page.show('connect', connectingScreen(this.pageLanguage))
      if (isJobStored && this.clientId !== null) {
        await this.returnToJob(spotifyReturn, this.clientId)
      } else {
        this.reportFirstSignIn(spotifyReturn)
      }
    } else if (isJobStored || (await this.hasSignIns())) {
      await this.showSetupOrJob()
    } else {
      await this.showSetup()
    }
  }

  private async isJobStored(): Promise<boolean> {
    return isJobStored(new IndexedDbJobStorage(await this.databaseOpener.sharedDatabase()))
  }

  private async showSetupOrJob(): Promise<void> {
    if (this.clientId === null) {
      await this.showSetup()
    } else {
      await this.openJob(this.clientId)
    }
  }

  private async returnToJob(spotifyReturn: SignInReturn, clientId: string): Promise<void> {
    const result = await signInResult(this.saveSignIn(spotifyReturn))
    await (await this.jobFlow(clientId)).openAfterSignIn(result)
  }

  private reportFirstSignIn(spotifyReturn: SignInReturn): void {
    const showNextStep = (): Promise<void> => this.showSetupOrJob()
    this.page.reportSignInFailure(this.saveSignIn(spotifyReturn).then(showNextStep), {
      tryAgain: () => {
        this.page.reportFailure(showNextStep())
      },
      changeClientId: this.clientId === null ? null : this.changeClientId,
    })
  }

  private saveSignIn(spotifyReturn: SignInReturn): Promise<void> {
    return this.runningJobs.markDuring(this.finishSignIn(spotifyReturn))
  }

  private async finishSignIn(spotifyReturn: SignInReturn): Promise<void> {
    if (spotifyReturn.status === 'refused') {
      throw refusedSignInError(spotifyReturn.error)
    }
    if (this.clientId === null) {
      throw new SignInError('not-started-here', 'this browser has no Client ID')
    }
    const redirectSignIn = this.redirectSignIn(this.clientId)
    const { role, tokens } = await redirectSignIn.finish(spotifyReturn)
    await this.tokenStorageByRole[role].saveTokens(tokens)
  }

  private async hasSignIns(): Promise<boolean> {
    const { SOURCE: sourceStorage, DESTINATION: destinationStorage } = this.tokenStorageByRole
    return (await sourceStorage.tokens()) !== null || (await destinationStorage.tokens()) !== null
  }

  private async showSetup(): Promise<void> {
    const setupValues = {
      redirectUri: redirectUri(location.href),
      savedClientId: { clientId: this.clientId, hasSignIns: await this.hasSignIns() },
    }
    const acceptClientId = (clientId: string): void => {
      this.page.reportFailure(this.useClientId(clientId))
    }
    this.page.show('setup', setupScreen(this.pageLanguage, setupValues, acceptClientId))
  }

  private async useClientId(clientId: string): Promise<void> {
    if (this.clientId !== null && (await this.isJobStored())) {
      await this.openJob(this.clientId)
      return
    }
    if (clientId !== this.clientId) {
      await this.tokenStorageByRole.SOURCE.deleteTokens()
      await this.tokenStorageByRole.DESTINATION.deleteTokens()
      this.signInsClientIdStorage.delete()
    }
    this.clientId = clientId
    this.clientIdStorage.save(clientId)
    await this.openJob(clientId)
  }

  private async openJob(clientId: string): Promise<void> {
    await (await this.jobFlow(clientId)).open()
  }

  private async jobFlow(clientId: string): Promise<JobFlow> {
    return new JobFlow(this.page, this.pageLanguage, {
      jobDatabase: await this.databaseOpener.ownDatabase(),
      spotifyAccess: this.spotifyAccess(clientId),
      runningJobs: this.runningJobs,
      screenWakeLock: new ScreenWakeLock(
        'wakeLock' in navigator ? navigator.wakeLock : null,
        this.pageVisibility,
      ),
      storagePersistence: new StoragePersistence('storage' in navigator ? navigator.storage : null),
      changeClientId: this.changeClientId,
    })
  }

  private spotifyAccess(clientId: string): SpotifyAccess {
    const redirectSignIn = this.redirectSignIn(clientId)
    return {
      httpClient: new FetchHttpClient(),
      formClient: new FetchFormClient(),
      clientId,
      requestGapMilliseconds: REQUEST_GAP_MILLISECONDS,
      tokenStorageByRole: this.tokenStorageByRole,
      signIn: async (role) => {
        this.signInsClientIdStorage.save(clientId)
        await redirectSignIn.start(role)
        return new Promise(() => undefined)
      },
    }
  }

  private redirectSignIn(clientId: string): RedirectSignIn {
    const spotifyApp = { clientId, redirectUri: redirectUri(location.href) }
    return new RedirectSignIn(spotifyApp, this.attemptStorage, {
      formClient: new FetchFormClient(),
      clock: new SystemClock(),
      openAddress: (address) => {
        location.assign(address)
      },
    })
  }
}

function takeSignInReturn(): SignInReturn | null {
  const spotifyReturn = signInReturn(location.href)
  if (spotifyReturn !== null) {
    history.replaceState(null, '', addressWithoutSignIn(location.href))
  }
  return spotifyReturn
}

function reloadWhenShownAgain(): void {
  addEventListener('pageshow', ({ persisted }) => {
    if (persisted) {
      location.reload()
    }
  })
}

export async function startApp(
  page: Page,
  pageLanguage: PageLanguage,
  runningJobs: RunningJobs,
): Promise<void> {
  const pageAddressOnLoopback = loopbackPageAddress(location.href)
  if (pageAddressOnLoopback !== null) {
    page.show('setup', localhostScreen(pageAddressOnLoopback, pageLanguage))
    return
  }
  reloadWhenShownAgain()
  await new App(page, pageLanguage, runningJobs).start(takeSignInReturn())
}
