import { DestinationPlaylists } from '../../src/engine/destination-playlists.ts'
import { DestinationWrites } from '../../src/engine/destination-writes.ts'
import { JobAccounts } from '../../src/engine/job-accounts.ts'
import { PausableJob } from '../../src/engine/pausable-job.ts'
import { AccountIdsReader } from '../../src/spotify/account-ids.ts'
import { Backoff } from '../../src/spotify/backoff.ts'
import type { Clock } from '../../src/spotify/clock.ts'
import { DestinationClient } from '../../src/spotify/destination-client.ts'
import type { AccountHttpClient } from '../../src/spotify/http-client.ts'
import { RequestRetries } from '../../src/spotify/request-retries.ts'
import { RetryingHttpClient } from '../../src/spotify/retrying-http-client.ts'
import { SignedInAccount } from '../../src/spotify/signed-in-account.ts'
import { SignedInHttpClient } from '../../src/spotify/signed-in-http-client.ts'
import { SourceClient } from '../../src/spotify/source-client.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import { StoredWait } from '../../src/spotify/stored-wait.ts'
import { TokenRefresh } from '../../src/spotify/token-refresh.ts'
import { UserPause } from '../../src/spotify/user-pause.ts'
import { InterruptingHttpClient } from './interrupting-http-client.ts'
import { seededRandom } from './seeded-random.ts'
import type { SimulatedRun } from './simulated-run.ts'

const DEMO_CLIENT_ID = 'demo-client-id'

type HttpClientByRole = Readonly<Record<Role, AccountHttpClient>>

export interface SimulatedEngine {
  readonly sourceClient: SourceClient
  readonly destinationClient: DestinationClient
  readonly pausableJob: PausableJob
  readonly destinationPlaylists: DestinationPlaylists
  readonly destinationWrites: DestinationWrites
  readonly clock: Clock
}

export function signedInAccount(
  { spotify, jobStorage, tokenStorageByRole }: SimulatedRun,
  role: Role,
  waitClock = spotify.clock,
): SignedInAccount {
  const requestRetries = new RequestRetries(new StoredWait(waitClock, jobStorage), seededRandom())
  const tokenRefresh = new TokenRefresh(spotify.formClient, DEMO_CLIENT_ID, requestRetries)
  return new SignedInAccount(tokenStorageByRole[role], tokenRefresh, spotify.clock)
}

function engineHttpClients(simulatedRun: SimulatedRun, waitClock: Clock): HttpClientByRole {
  const { spotify, jobStorage, interruptionPoint } = simulatedRun
  const engineHttpClient = (role: Role): AccountHttpClient => {
    const account = signedInAccount(simulatedRun, role, waitClock)
    const signedInHttpClient = new SignedInHttpClient(spotify.httpClient, account)
    const storedWait = new StoredWait(waitClock, jobStorage)
    const httpClient = new RetryingHttpClient(signedInHttpClient, storedWait, seededRandom())
    return new InterruptingHttpClient(httpClient, interruptionPoint)
  }
  return { SOURCE: engineHttpClient('SOURCE'), DESTINATION: engineHttpClient('DESTINATION') }
}

export function simulatedEngine(
  simulatedRun: SimulatedRun,
  waitClock = simulatedRun.spotify.clock,
): SimulatedEngine {
  const { jobStorage, tokenStorageByRole } = simulatedRun
  const { clock } = simulatedRun.spotify
  const httpClientByRole = engineHttpClients(simulatedRun, waitClock)
  const sourceClient = new SourceClient(httpClientByRole.SOURCE)
  const destinationClient = new DestinationClient(httpClientByRole.DESTINATION)
  const accountIdsReaderByRole = {
    SOURCE: new AccountIdsReader(sourceClient, tokenStorageByRole.SOURCE),
    DESTINATION: new AccountIdsReader(destinationClient, tokenStorageByRole.DESTINATION),
  }
  const jobAccounts = new JobAccounts(accountIdsReaderByRole, jobStorage)
  const pausableJob = new PausableJob(jobStorage, clock, jobAccounts)
  const backoff = new Backoff(new StoredWait(clock, jobStorage), seededRandom())
  const destinationWrites = new DestinationWrites(destinationClient, backoff, new UserPause())
  const destinationPlaylists = new DestinationPlaylists(
    destinationClient,
    accountIdsReaderByRole.DESTINATION,
  )
  return {
    sourceClient,
    destinationClient,
    destinationPlaylists,
    destinationWrites,
    pausableJob,
    clock,
  }
}
