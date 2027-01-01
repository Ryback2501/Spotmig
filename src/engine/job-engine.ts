import { AccountIdsReader } from '../spotify/account-ids.ts'
import { Backoff } from '../spotify/backoff.ts'
import type { Clock } from '../spotify/clock.ts'
import { DestinationClient } from '../spotify/destination-client.ts'
import type { FormClient } from '../spotify/form-client.ts'
import type { AccountHttpClient, HttpClient } from '../spotify/http-client.ts'
import { PacedHttpClient } from '../spotify/paced-http-client.ts'
import { PausableClock } from '../spotify/pausable-clock.ts'
import { PausableHttpClient } from '../spotify/pausable-http-client.ts'
import { RequestRetries } from '../spotify/request-retries.ts'
import { RetryingHttpClient } from '../spotify/retrying-http-client.ts'
import { SignedInAccount } from '../spotify/signed-in-account.ts'
import { SignedInHttpClient } from '../spotify/signed-in-http-client.ts'
import { SourceClient } from '../spotify/source-client.ts'
import type { Role } from '../spotify/spotify-request.ts'
import { StoredTokenHttpClient } from '../spotify/stored-token-http-client.ts'
import { StoredWait } from '../spotify/stored-wait.ts'
import { TokenRefresh } from '../spotify/token-refresh.ts'
import type { TokenStorage } from '../spotify/token-storage.ts'
import { UserPause } from '../spotify/user-pause.ts'
import { DestinationPlaylists } from './destination-playlists.ts'
import { DestinationWrites } from './destination-writes.ts'
import { JobAccounts } from './job-accounts.ts'
import type { JobStorage } from './job-storage.ts'
import type { MigrationEngine } from './migration-parts.ts'
import { type JobOutcome, type JobWork, PausableJob } from './pausable-job.ts'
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
  readonly singleTryReaderByRole: Readonly<Record<Role, AccountIdsReader>>
  private readonly reportedJob: ReportedJob
  private readonly userPause = new UserPause()

  constructor(dependencies: JobEngineDependencies, jobProgress: JobProgress) {
    const { random, jobStorage, tokenStorageByRole } = dependencies
    const clock = new PausableClock(dependencies.clock, this.userPause)
    const storedWait = new StoredWait(clock, jobStorage, rateLimitListener(jobProgress))
    const httpClient = new PacedHttpClient(
      dependencies.httpClient,
      clock,
      dependencies.requestGapMilliseconds,
    )
    const pacedDependencies = { ...dependencies, httpClient }
    const httpClientByRole = accountHttpClients(pacedDependencies, storedWait, this.userPause)
    this.clock = clock
    this.sourceClient = new SourceClient(httpClientByRole.SOURCE)
    this.destinationClient = new DestinationClient(httpClientByRole.DESTINATION)
    this.accountIdsReaderByRole = {
      SOURCE: new AccountIdsReader(this.sourceClient, tokenStorageByRole.SOURCE),
      DESTINATION: new AccountIdsReader(this.destinationClient, tokenStorageByRole.DESTINATION),
    }
    this.singleTryReaderByRole = singleTryReaders(httpClient, tokenStorageByRole)
    this.destinationPlaylists = new DestinationPlaylists(
      this.destinationClient,
      this.accountIdsReaderByRole.DESTINATION,
    )
    this.destinationWrites = new DestinationWrites(
      this.destinationClient,
      new Backoff(storedWait, random),
      this.userPause,
    )
    const jobAccounts = new JobAccounts(this.accountIdsReaderByRole, jobStorage)
    const { userPause } = this
    const pausableJob = new PausableJob({ jobStorage, clock, jobAccounts, userPause })
    this.reportedJob = new ReportedJob(pausableJob, jobProgress)
  }

  pause(): void {
    this.userPause.request()
  }

  async run(work: JobWork): Promise<JobOutcome> {
    try {
      return await this.reportedJob.run(work)
    } finally {
      this.userPause.withdraw()
    }
  }
}

function singleTryReaders(
  httpClient: HttpClient,
  { SOURCE: sourceTokens, DESTINATION: destinationTokens }: Readonly<Record<Role, TokenStorage>>,
): Readonly<Record<Role, AccountIdsReader>> {
  const sourceClient = new SourceClient(new StoredTokenHttpClient(httpClient, sourceTokens))
  const destinationClient = new DestinationClient(
    new StoredTokenHttpClient(httpClient, destinationTokens),
  )
  return {
    SOURCE: new AccountIdsReader(sourceClient, sourceTokens),
    DESTINATION: new AccountIdsReader(destinationClient, destinationTokens),
  }
}

function accountHttpClients(
  dependencies: JobEngineDependencies,
  storedWait: StoredWait,
  userPause: UserPause,
): Readonly<Record<Role, AccountHttpClient>> {
  const { httpClient, formClient, clientId, clock, random, tokenStorageByRole } = dependencies
  const requestRetries = new RequestRetries(storedWait, random)
  const accountHttpClient = (role: Role): AccountHttpClient => {
    const tokenRefresh = new TokenRefresh(formClient, clientId, requestRetries)
    const signedInAccount = new SignedInAccount(tokenStorageByRole[role], tokenRefresh, clock)
    const signedInHttpClient = new SignedInHttpClient(httpClient, signedInAccount)
    const pausableHttpClient = new PausableHttpClient(signedInHttpClient, userPause)
    return new RetryingHttpClient(pausableHttpClient, storedWait, random)
  }
  return { SOURCE: accountHttpClient('SOURCE'), DESTINATION: accountHttpClient('DESTINATION') }
}
