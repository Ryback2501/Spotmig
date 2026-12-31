import type { AccountHttpClient } from '../../src/spotify/http-client.ts'
import { RequestRetries } from '../../src/spotify/request-retries.ts'
import { RetryingHttpClient } from '../../src/spotify/retrying-http-client.ts'
import { SignedInAccount } from '../../src/spotify/signed-in-account.ts'
import { SignedInHttpClient } from '../../src/spotify/signed-in-http-client.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import { StoredWait } from '../../src/spotify/stored-wait.ts'
import { TokenRefresh } from '../../src/spotify/token-refresh.ts'
import { seededRandom } from './seeded-random.ts'
import type { SimulatedRun } from './simulated-run.ts'

const DEMO_CLIENT_ID = 'demo-client-id'

export function signedInAccount(
  { spotify, jobStorage, tokenStorageByRole }: SimulatedRun,
  role: Role,
  waitClock = spotify.clock,
): SignedInAccount {
  const requestRetries = new RequestRetries(new StoredWait(waitClock, jobStorage), seededRandom())
  const tokenRefresh = new TokenRefresh(spotify.formClient, DEMO_CLIENT_ID, requestRetries)
  return new SignedInAccount(tokenStorageByRole[role], tokenRefresh, spotify.clock)
}

export function engineHttpClient(
  simulatedRun: SimulatedRun,
  role: Role,
  waitClock = simulatedRun.spotify.clock,
): AccountHttpClient {
  const { spotify, jobStorage } = simulatedRun
  const storedWait = new StoredWait(waitClock, jobStorage)
  const account = signedInAccount(simulatedRun, role, waitClock)
  const signedInHttpClient = new SignedInHttpClient(spotify.httpClient, account)
  return new RetryingHttpClient(signedInHttpClient, storedWait, seededRandom())
}
