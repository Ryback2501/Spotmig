import { type AccountClient, AccountIdsReader } from '../spotify/account-ids.ts'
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
    const singleTryClientByRole = singleTryHttpClients(dependencies, storedWait, this.userPause)
    const retryingClient = (role: Role): AccountHttpClient =>
      new RetryingHttpClient(singleTryClientByRole[role], storedWait, random)
    this.clock = clock
    this.sourceClient = new SourceClient(retryingClient('SOURCE'))
    this.destinationClient = new DestinationClient(retryingClient('DESTINATION'))
    this.accountIdsReaderByRole = accountIdsReaders(
      { SOURCE: this.sourceClient, DESTINATION: this.destinationClient },
      tokenStorageByRole,
    )
    this.singleTryReaderByRole = accountIdsReaders(
      {
        SOURCE: new SourceClient(singleTryClientByRole.SOURCE),
        DESTINATION: new DestinationClient(singleTryClientByRole.DESTINATION),
      },
      tokenStorageByRole,
    )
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

function accountIdsReaders(
  accountClientByRole: Readonly<Record<Role, AccountClient>>,
  tokenStorageByRole: Readonly<Record<Role, TokenStorage>>,
): Readonly<Record<Role, AccountIdsReader>> {
  const accountIdsReader = (role: Role): AccountIdsReader =>
    new AccountIdsReader(accountClientByRole[role], tokenStorageByRole[role])
  return { SOURCE: accountIdsReader('SOURCE'), DESTINATION: accountIdsReader('DESTINATION') }
}

function singleTryHttpClients(
  dependencies: JobEngineDependencies,
  storedWait: StoredWait,
  userPause: UserPause,
): Readonly<Record<Role, AccountHttpClient>> {
  const { formClient, clientId, clock, random, tokenStorageByRole } = dependencies
  const pacedHttpClient = new PacedHttpClient(
    dependencies.httpClient,
    clock,
    dependencies.requestGapMilliseconds,
  )
  const requestRetries = new RequestRetries(storedWait, random)
  const singleTryHttpClient = (role: Role): AccountHttpClient => {
    const tokenRefresh = new TokenRefresh(formClient, clientId, requestRetries)
    const signedInAccount = new SignedInAccount(tokenStorageByRole[role], tokenRefresh, clock)
    const signedInHttpClient = new SignedInHttpClient(pacedHttpClient, signedInAccount)
    return new PausableHttpClient(signedInHttpClient, userPause)
  }
  return {
    SOURCE: singleTryHttpClient('SOURCE'),
    DESTINATION: singleTryHttpClient('DESTINATION'),
  }
}
