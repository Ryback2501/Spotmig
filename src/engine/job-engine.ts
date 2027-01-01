import { AccountIdsReader } from '../spotify/account-ids.ts'
import { Backoff } from '../spotify/backoff.ts'
import type { Clock } from '../spotify/clock.ts'
import { DestinationClient } from '../spotify/destination-client.ts'
import type { FormClient } from '../spotify/form-client.ts'
import type { AccountHttpClient, HttpClient } from '../spotify/http-client.ts'
import { PacedHttpClient } from '../spotify/paced-http-client.ts'
import { RequestRetries } from '../spotify/request-retries.ts'
import { RetryingHttpClient } from '../spotify/retrying-http-client.ts'
import { SignedInAccount } from '../spotify/signed-in-account.ts'
import { SignedInHttpClient } from '../spotify/signed-in-http-client.ts'
import { SourceClient } from '../spotify/source-client.ts'
import type { Role } from '../spotify/spotify-request.ts'
import { StoredWait } from '../spotify/stored-wait.ts'
import { TokenRefresh } from '../spotify/token-refresh.ts'
import type { TokenStorage } from '../spotify/token-storage.ts'
import { UserPause } from '../spotify/user-pause.ts'
import { DestinationPlaylists } from './destination-playlists.ts'
import { DestinationWrites } from './destination-writes.ts'
import { JobAccounts } from './job-accounts.ts'
import type { JobStorage } from './job-storage.ts'
import type { MigrationEngine } from './migration-parts.ts'
import { PausableJob } from './pausable-job.ts'
import { type JobProgress, rateLimitListener, ReportedJob } from './reported-job.ts'

export interface JobEngineDependencies {
  readonly httpClient: HttpClient
  readonly formClient: FormClient
  readonly clientId: string
  readonly requestGapMilliseconds: number
  readonly clock: Clock
  readonly random: () => number
  readonly tokenStorageByRole: Readonly<Record<Role, TokenStorage>>
  readonly jobStorage: JobStorage
}

export class JobEngine implements MigrationEngine {
  readonly clock: Clock
  readonly sourceClient: SourceClient
  readonly destinationClient: DestinationClient
  readonly destinationPlaylists: DestinationPlaylists
  readonly destinationWrites: DestinationWrites
  readonly accountIdsReaderByRole: Readonly<Record<Role, AccountIdsReader>>
  readonly reportedJob: ReportedJob

  constructor(dependencies: JobEngineDependencies, jobProgress: JobProgress) {
    const { clock, random, jobStorage, tokenStorageByRole, requestGapMilliseconds } = dependencies
    const httpClient = new PacedHttpClient(dependencies.httpClient, clock, requestGapMilliseconds)
    const storedWait = new StoredWait(clock, jobStorage, rateLimitListener(jobProgress))
    const pacedDependencies = { ...dependencies, httpClient }
    this.clock = clock
    this.sourceClient = new SourceClient(accountHttpClient('SOURCE', pacedDependencies, storedWait))
    this.destinationClient = new DestinationClient(
      accountHttpClient('DESTINATION', pacedDependencies, storedWait),
    )
    this.accountIdsReaderByRole = {
      SOURCE: new AccountIdsReader(this.sourceClient, tokenStorageByRole.SOURCE),
      DESTINATION: new AccountIdsReader(this.destinationClient, tokenStorageByRole.DESTINATION),
    }
    this.destinationPlaylists = new DestinationPlaylists(
      this.destinationClient,
      this.accountIdsReaderByRole.DESTINATION,
    )
    this.destinationWrites = new DestinationWrites(
      this.destinationClient,
      new Backoff(storedWait, random),
      new UserPause(),
    )
    const jobAccounts = new JobAccounts(this.accountIdsReaderByRole, jobStorage)
    this.reportedJob = new ReportedJob(new PausableJob(jobStorage, clock, jobAccounts), jobProgress)
  }
}

function accountHttpClient(
  role: Role,
  { httpClient, formClient, clientId, clock, random, tokenStorageByRole }: JobEngineDependencies,
  storedWait: StoredWait,
): AccountHttpClient {
  const tokenRefresh = new TokenRefresh(
    formClient,
    clientId,
    new RequestRetries(storedWait, random),
  )
  const signedInAccount = new SignedInAccount(tokenStorageByRole[role], tokenRefresh, clock)
  const signedInHttpClient = new SignedInHttpClient(httpClient, signedInAccount)
  return new RetryingHttpClient(signedInHttpClient, storedWait, random)
}
