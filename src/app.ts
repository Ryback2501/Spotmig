import { FetchFormClient } from './browser/fetch-form-client.ts'
import { FetchHttpClient } from './browser/fetch-http-client.ts'
import { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import type { SpotifyAccess } from './browser-job.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { JobFlow } from './job-flow.ts'
import { loopbackPageAddress, redirectUri } from './page-address.ts'
import { SingleTabDatabaseOpener } from './single-tab-database-opener.ts'
import { RedirectSignIn } from './spotify/redirect-sign-in.ts'
import type { SignInAttempt } from './spotify/sign-in-attempt.ts'
import { SignInError } from './spotify/sign-in-failure.ts'
import {
  addressWithoutSignIn,
  refusedSignInError,
  type SignInReturn,
  signInReturn,
} from './spotify/sign-in-return.ts'
import { SystemClock } from './spotify/system-clock.ts'
import { DATABASE_NAME, type JobDatabase } from './storage/job-database.ts'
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
  private readonly changeClientId = (): void => {
    this.page.reportFailure(this.showSetup())
  }
  private clientId = this.signInsClientIdStorage.value() ?? this.clientIdStorage.text()
  private pendingDatabase: Promise<JobDatabase> | null = null

  constructor(page: Page, pageLanguage: PageLanguage) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.databaseOpener = new SingleTabDatabaseOpener(page, pageLanguage, {
      databaseName: DATABASE_NAME,
      locks: 'locks' in navigator ? navigator.locks : null,
    })
  }

  async start(spotifyReturn: SignInReturn | null): Promise<void> {
    if (spotifyReturn !== null) {
      this.page.show('connect', connectingScreen(this.pageLanguage))
      this.page.reportSignInFailure(this.finishSignIn(spotifyReturn), {
        tryAgain: () => {
          this.page.reportFailure(this.showSetupOrConnectStep())
        },
        changeClientId: this.clientId === null ? null : this.changeClientId,
      })
    } else if (await this.hasSignIns()) {
      await this.showSetupOrConnectStep()
    } else {
      await this.showSetup()
    }
  }

  private async showSetupOrConnectStep(): Promise<void> {
    if (this.clientId === null) {
      await this.showSetup()
    } else {
      await this.showConnectStep(this.clientId)
    }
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
    await this.showConnectStep(this.clientId)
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
    if (clientId !== this.clientId) {
      await this.tokenStorageByRole.SOURCE.deleteTokens()
      await this.tokenStorageByRole.DESTINATION.deleteTokens()
      this.signInsClientIdStorage.delete()
    }
    this.clientId = clientId
    this.clientIdStorage.save(clientId)
    await this.showConnectStep(clientId)
  }

  private async showConnectStep(clientId: string): Promise<void> {
    this.pendingDatabase ??= this.databaseOpener.openEmpty()
    const jobFlow = new JobFlow(this.page, this.pageLanguage, {
      jobDatabase: await this.pendingDatabase,
      spotifyAccess: this.spotifyAccess(clientId),
      screenWakeLock: new ScreenWakeLock('wakeLock' in navigator ? navigator.wakeLock : null),
      changeClientId: this.changeClientId,
    })
    jobFlow.start()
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

export async function startApp(page: Page, pageLanguage: PageLanguage): Promise<void> {
  const pageAddressOnLoopback = loopbackPageAddress(location.href)
  if (pageAddressOnLoopback !== null) {
    page.show('setup', localhostScreen(pageAddressOnLoopback, pageLanguage))
    return
  }
  reloadWhenShownAgain()
  await new App(page, pageLanguage).start(takeSignInReturn())
}
