import { DestinationPlaylists } from '../../src/engine/destination-playlists.ts'
import { DestinationWrites } from '../../src/engine/destination-writes.ts'
import { JobAccounts } from '../../src/engine/job-accounts.ts'
import { PausableJob } from '../../src/engine/pausable-job.ts'
import { type JobProgress, rateLimitListener, ReportedJob } from '../../src/engine/reported-job.ts'
import { DEMO_CLIENT_ID } from '../../src/fake/demo-spotify.ts'
import { AccountIdsReader } from '../../src/spotify/account-ids.ts'
import { Backoff } from '../../src/spotify/backoff.ts'
import type { Clock } from '../../src/spotify/clock.ts'
import { DestinationClient } from '../../src/spotify/destination-client.ts'
import type { AccountHttpClient } from '../../src/spotify/http-client.ts'
import { PausableClock } from '../../src/spotify/pausable-clock.ts'
import { PausableHttpClient } from '../../src/spotify/pausable-http-client.ts'
import { RequestRetries } from '../../src/spotify/request-retries.ts'
import { RetryingHttpClient } from '../../src/spotify/retrying-http-client.ts'
import { SignedInAccount } from '../../src/spotify/signed-in-account.ts'
import { SignedInHttpClient } from '../../src/spotify/signed-in-http-client.ts'
import { SourceClient } from '../../src/spotify/source-client.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import { StoredWait } from '../../src/spotify/stored-wait.ts'
import { TokenRefresh } from '../../src/spotify/token-refresh.ts'
import type { UserPause } from '../../src/spotify/user-pause.ts'
import { InterruptingHttpClient } from './interrupting-http-client.ts'
import { PausingHttpClient } from './pausing-http-client.ts'
import { seededRandom } from './seeded-random.ts'
import type { SimulatedRun } from './simulated-run.ts'

type HttpClientByRole = Readonly<Record<Role, AccountHttpClient>>

export interface SimulatedEngine {
  readonly sourceClient: SourceClient
  readonly destinationClient: DestinationClient
  readonly reportedJob: ReportedJob
  readonly destinationPlaylists: DestinationPlaylists
  readonly destinationWrites: DestinationWrites
  readonly clock: Clock
}

export function signedInAccount(
  { spotify, jobStorages, tokenStorageByRole }: SimulatedRun,
  role: Role,
  storedWait = new StoredWait(spotify.clock, jobStorages.jobStorage),
): SignedInAccount {
  const requestRetries = new RequestRetries(storedWait, seededRandom())
  const tokenRefresh = new TokenRefresh(spotify.formClient, DEMO_CLIENT_ID, requestRetries)
  return new SignedInAccount(tokenStorageByRole[role], tokenRefresh, spotify.clock)
}

function engineHttpClients(
  simulatedRun: SimulatedRun,
  userPause: UserPause,
  storedWait: StoredWait,
): HttpClientByRole {
  const { spotify, interruptionPoint, pausePoint } = simulatedRun
  const engineHttpClient = (role: Role): AccountHttpClient => {
    const account = signedInAccount(simulatedRun, role, storedWait)
    const signedInHttpClient = new SignedInHttpClient(spotify.httpClient, account)
    const pausingHttpClient = new PausingHttpClient(signedInHttpClient, pausePoint, userPause)
    const pausableHttpClient = new PausableHttpClient(pausingHttpClient, userPause)
    const httpClient = new RetryingHttpClient(pausableHttpClient, storedWait, seededRandom())
    return new InterruptingHttpClient(httpClient, interruptionPoint)
  }
  return { SOURCE: engineHttpClient('SOURCE'), DESTINATION: engineHttpClient('DESTINATION') }
}

export function simulatedEngine(
  simulatedRun: SimulatedRun,
  userPause: UserPause,
  jobProgress: JobProgress,
): SimulatedEngine {
  const { jobStorages, tokenStorageByRole, interruptingClock } = simulatedRun
  const { jobStorage } = jobStorages
  const clock = new PausableClock(simulatedRun.spotify.clock, userPause)
  const storedWait = new StoredWait(
    interruptingClock ?? clock,
    jobStorage,
    rateLimitListener(jobProgress),
  )
  const httpClientByRole = engineHttpClients(simulatedRun, userPause, storedWait)
  const sourceClient = new SourceClient(httpClientByRole.SOURCE)
  const destinationClient = new DestinationClient(httpClientByRole.DESTINATION)
  const accountIdsReaderByRole = {
    SOURCE: new AccountIdsReader(sourceClient, tokenStorageByRole.SOURCE),
    DESTINATION: new AccountIdsReader(destinationClient, tokenStorageByRole.DESTINATION),
  }
  const jobAccounts = new JobAccounts(accountIdsReaderByRole, jobStorage)
  const pausableJob = new PausableJob(jobStorage, clock, jobAccounts)
  const backoff = new Backoff(new StoredWait(clock, jobStorage), seededRandom())
  const destinationWrites = new DestinationWrites(destinationClient, backoff, userPause)
  const destinationPlaylists = new DestinationPlaylists(
    destinationClient,
    accountIdsReaderByRole.DESTINATION,
  )
  return {
    sourceClient,
    destinationClient,
    destinationPlaylists,
    destinationWrites,
    reportedJob: new ReportedJob(pausableJob, jobProgress),
    clock,
  }
}
