import { BrowserJob } from '../../src/browser-job.ts'
import { migrationPlan } from '../../src/engine/migration-plan.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import type { DemoStorage } from '../../src/fake/demo-storage.ts'
import { DEMO_CLIENT_ID, DemoSpotify } from '../../src/fake/demo-spotify.ts'
import { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import { IndexedDbDemoStorage } from '../../src/storage/indexed-db-demo-storage.ts'
import type { JobDatabase } from '../../src/storage/job-database.ts'
import { MemoryTokenStorage } from '../../src/storage/memory-token-storage.ts'
import type { DestinationContent } from './destination-difference.ts'
import { InstantClock } from './instant-clock.ts'
import { InterruptingHttpClient } from './interrupting-http-client.ts'
import { type Interruption, InterruptionPoint } from './interruption-point.ts'
import { outcomeLines } from './outcome-lines.ts'
import { RunPhase } from './run-phase.ts'
import { selectionFrom } from './selection-option.ts'

const USUAL_DEMO_OPTIONS = { problem: null, libraryName: null }

function checkFinished(outcome: JobOutcome): void {
  if (outcome.status !== 'finished') {
    throw new Error(`the demo job did not finish: ${outcomeLines(outcome).join(', ')}`)
  }
}

export class DemoJob {
  private readonly browserJob: BrowserJob
  private readonly demoStorage: DemoStorage

  private constructor(browserJob: BrowserJob, demoStorage: DemoStorage) {
    this.browserJob = browserJob
    this.demoStorage = demoStorage
  }

  static async open(jobDatabase: JobDatabase, interruption?: Interruption): Promise<DemoJob> {
    const demoStorage = new IndexedDbDemoStorage(jobDatabase)
    const history = await demoStorage.history()
    const demoSpotify = new DemoSpotify(new InstantClock(), USUAL_DEMO_OPTIONS, {
      demoStorage,
      history,
    })
    const spotifyAccess = {
      httpClient: new InterruptingHttpClient(
        demoSpotify.httpClient,
        new InterruptionPoint(interruption, new RunPhase()),
      ),
      formClient: demoSpotify.formClient,
      clientId: DEMO_CLIENT_ID,
      requestGapMilliseconds: 0,
      tokenStorageByRole: {
        SOURCE: new MemoryTokenStorage('SOURCE', demoSpotify.keptTokens('SOURCE')),
        DESTINATION: new MemoryTokenStorage('DESTINATION', demoSpotify.keptTokens('DESTINATION')),
      },
      signIn: () => Promise.reject(new Error('the demo job is already signed in')),
    }
    return new DemoJob(new BrowserJob(jobDatabase, spotifyAccess, () => undefined), demoStorage)
  }

  async takeSnapshot(): Promise<void> {
    checkFinished(await this.browserJob.snapshotJob.run())
  }

  async migrate(selectionText: string): Promise<void> {
    const snapshot = await this.browserJob.snapshotJob.snapshot()
    const job = migrationPlan(snapshot, selectionFrom(selectionText, snapshot.playlists))
    checkFinished(await this.browserJob.migrationRun(() => undefined).run(job, 'fast'))
  }

  async resume(): Promise<JobOutcome> {
    const { job, likedOrder } = await this.browserJob.latestMigration()
    return this.browserJob.migrationRun(() => undefined).resume(job, likedOrder)
  }

  async destinationContent(): Promise<DestinationContent> {
    const { writes } = await this.demoStorage.history()
    const fakeSpotify = new FakeSpotify(demoAccount())
    fakeSpotify.repeatWrites(writes)
    return {
      playlists: fakeSpotify.destinationPlaylists(),
      libraryUris: fakeSpotify.destinationLibraryUris(),
    }
  }
}
