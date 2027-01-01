import { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import { DEMO_CLIENT_ID, type DemoOptions, DemoSpotify } from './fake/demo-spotify.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { JobFlow } from './job-flow.ts'
import { SingleTabDatabaseOpener } from './single-tab-database-opener.ts'
import { SystemClock } from './spotify/system-clock.ts'
import { DEMO_DATABASE_NAME } from './storage/job-database.ts'
import { MemoryTokenStorage } from './storage/memory-token-storage.ts'
import type { Page } from './ui/page.ts'

export async function startDemo(
  page: Page,
  pageLanguage: PageLanguage,
  options: DemoOptions,
): Promise<void> {
  const hasLocks = options.problem !== 'no-locks' && 'locks' in navigator
  const hasWakeLock = options.problem !== 'no-wake-lock' && 'wakeLock' in navigator
  const databaseOpener = new SingleTabDatabaseOpener(page, pageLanguage, {
    databaseName: DEMO_DATABASE_NAME,
    locks: hasLocks ? navigator.locks : null,
  })
  const jobDatabase = await databaseOpener.openEmpty()
  const demoSpotify = new DemoSpotify(new SystemClock(), options)
  const jobFlow = new JobFlow(page, pageLanguage, {
    jobDatabase,
    spotifyAccess: {
      httpClient: demoSpotify.httpClient,
      formClient: demoSpotify.formClient,
      clientId: DEMO_CLIENT_ID,
      requestGapMilliseconds: demoSpotify.requestGapMilliseconds,
      tokenStorageByRole: {
        SOURCE: new MemoryTokenStorage('SOURCE', null),
        DESTINATION: new MemoryTokenStorage('DESTINATION', null),
      },
      signIn: (role) => Promise.resolve(demoSpotify.signIn(role)),
    },
    screenWakeLock: new ScreenWakeLock(hasWakeLock ? navigator.wakeLock : null),
    changeClientId: null,
    onResume: () => {
      demoSpotify.endProblem()
    },
    onRetry: () => {
      demoSpotify.acceptRefusedItems()
    },
  })
  jobFlow.start()
}
