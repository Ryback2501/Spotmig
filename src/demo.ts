import { PageVisibility } from './browser/page-visibility.ts'
import type { RunningJobs } from './browser/running-jobs.ts'
import { ScreenWakeLock } from './browser/screen-wake-lock.ts'
import { StoragePersistence } from './browser/storage-persistence.ts'
import type { SpotifyAccess } from './browser-job.ts'
import { isJobStored } from './engine/job-stage.ts'
import { DEMO_CLIENT_ID, type DemoOptions, DemoSpotify } from './fake/demo-spotify.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { JobFlow, type JobFlowSettings } from './job-flow.ts'
import { SingleTabDatabaseOpener } from './single-tab-database-opener.ts'
import { SystemClock } from './spotify/system-clock.ts'
import type { Role } from './spotify/spotify-request.ts'
import type { AccountTokens } from './spotify/token-storage.ts'
import { IndexedDbDemoStorage } from './storage/indexed-db-demo-storage.ts'
import { IndexedDbJobStorage } from './storage/indexed-db-job-storage.ts'
import {
  DEMO_DATABASE_NAME,
  type IndexedDbEnvironment,
  type JobDatabase,
} from './storage/job-database.ts'
import { MemoryTokenStorage } from './storage/memory-token-storage.ts'
import type { Page } from './ui/page.ts'
import { newerJobScreen } from './ui/text-screens.ts'

const NO_INDEXED_DB: IndexedDbEnvironment = {
  indexedDB: {
    open: () => {
      throw new Error('storage is blocked')
    },
  },
  IDBKeyRange,
}

interface DemoStart {
  readonly options: DemoOptions
  readonly runningJobs: RunningJobs
}

function demoDatabaseName({ libraryName }: DemoOptions): string {
  return libraryName === null ? DEMO_DATABASE_NAME : `${DEMO_DATABASE_NAME}:${libraryName}`
}

function demoPersistence({ problem }: DemoOptions): StoragePersistence {
  const answer = (): Promise<boolean> => Promise.resolve(problem !== 'no-persistence')
  return new StoragePersistence({ persisted: answer, persist: answer })
}

function demoAccess(demoSpotify: DemoSpotify, hasJob: boolean): SpotifyAccess {
  const firstTokens = (role: Role): AccountTokens | null =>
    hasJob ? demoSpotify.keptTokens(role) : null
  return {
    httpClient: demoSpotify.httpClient,
    formClient: demoSpotify.formClient,
    clientId: DEMO_CLIENT_ID,
    requestGapMilliseconds: demoSpotify.requestGapMilliseconds,
    tokenStorageByRole: {
      SOURCE: new MemoryTokenStorage('SOURCE', firstTokens('SOURCE')),
      DESTINATION: new MemoryTokenStorage('DESTINATION', firstTokens('DESTINATION')),
    },
    signIn: (role) => Promise.resolve(demoSpotify.signIn(role)),
  }
}

async function demoSettings(
  jobDatabase: JobDatabase,
  { options, runningJobs }: DemoStart,
): Promise<JobFlowSettings> {
  const pageVisibility = new PageVisibility(document)
  const hasWakeLock = options.problem !== 'no-wake-lock' && 'wakeLock' in navigator
  const hasJob = await isJobStored(new IndexedDbJobStorage(jobDatabase))
  const demoStorage = new IndexedDbDemoStorage(jobDatabase)
  const demoSpotify = new DemoSpotify(
    new SystemClock(),
    hasJob && options.problem === 'same-account' ? { ...options, problem: null } : options,
    { demoStorage, history: await demoStorage.history() },
  )
  pageVisibility.onShown(() => {
    demoSpotify.loseAnswer()
  })
  return {
    jobDatabase,
    spotifyAccess: demoAccess(demoSpotify, hasJob),
    runningJobs,
    screenWakeLock: new ScreenWakeLock(hasWakeLock ? navigator.wakeLock : null, pageVisibility),
    storagePersistence: demoPersistence(options),
    changeClientId: null,
    onResume: () => {
      demoSpotify.endProblem()
    },
    onRetry: () => {
      demoSpotify.acceptRefusedItems()
    },
    onDiscard: () => {
      demoSpotify.startAfresh()
    },
  }
}

export async function startDemo(
  page: Page,
  pageLanguage: PageLanguage,
  demoStart: DemoStart,
): Promise<void> {
  const { options } = demoStart
  if (options.problem === 'newer-job') {
    page.show('connect', newerJobScreen(pageLanguage))
    return
  }
  const hasLocks = options.problem !== 'no-locks' && 'locks' in navigator
  const databaseOpener = new SingleTabDatabaseOpener(page, pageLanguage, {
    databaseName: demoDatabaseName(options),
    locks: hasLocks ? navigator.locks : null,
    indexedDbEnvironment: options.problem === 'no-storage' ? NO_INDEXED_DB : window,
  })
  const jobDatabase = await databaseOpener.ownDatabase()
  const settings = await demoSettings(jobDatabase, demoStart)
  await new JobFlow(page, pageLanguage, settings).open()
}
