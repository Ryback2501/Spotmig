import { type Backoff, MAXIMUM_ATTEMPTS } from '../spotify/backoff.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import { NetworkError } from '../spotify/http-client.ts'
import { isUncertain } from '../spotify/request-retries.ts'
import { SignInNeededError } from '../spotify/signed-in-account.ts'
import { type SpotifyRequest, SpotifyRequestError } from '../spotify/spotify-request.ts'
import { TokenRefreshError } from '../spotify/token-refresh.ts'
import { PausedByUserError, type UserPause } from '../spotify/user-pause.ts'
import { isRefusedBatch } from './refused-batch.ts'

export interface WriteResult<Result> {
  confirmedResult(body: unknown): Result
  findResult(): Promise<Result | null>
  cancel?(): Promise<void>
  refusedResult?(status: number): Result
}

type SendingOutcome<Result> =
  { readonly status: 'known'; readonly result: Result } | { readonly status: 'uncertain' }

function isUncertainWrite(error: unknown): boolean {
  return error instanceof SpotifyRequestError
    ? isUncertain(error.response)
    : error instanceof NetworkError
}

function isCertainlyNotApplied(error: unknown): boolean {
  return (
    (error instanceof SpotifyRequestError && !isUncertain(error.response)) ||
    error instanceof PausedByUserError ||
    error instanceof SignInNeededError ||
    error instanceof TokenRefreshError
  )
}

export class DestinationWrites {
  private readonly destinationClient: DestinationClient
  private readonly backoff: Backoff
  private readonly userPause: UserPause

  constructor(destinationClient: DestinationClient, backoff: Backoff, userPause: UserPause) {
    this.destinationClient = destinationClient
    this.backoff = backoff
    this.userPause = userPause
  }

  async send<Result>(request: SpotifyRequest, result: WriteResult<Result>): Promise<Result> {
    for (let attemptNumber = 1; ; attemptNumber += 1) {
      const outcome = await this.sendingOutcome(request, result, attemptNumber)
      if (outcome.status === 'known') {
        return outcome.result
      }
      await this.backoff.start(attemptNumber, 'connection-problem')
      const foundResult = await this.userPause.postponeDuring(() => result.findResult())
      if (foundResult !== null) {
        return foundResult
      }
    }
  }

  private async sendingOutcome<Result>(
    request: SpotifyRequest,
    result: WriteResult<Result>,
    attemptNumber: number,
  ): Promise<SendingOutcome<Result>> {
    try {
      const body = await this.destinationClient.send(request)
      return { status: 'known', result: result.confirmedResult(body) }
    } catch (error) {
      if (result.refusedResult !== undefined && isRefusedBatch(error)) {
        return { status: 'known', result: result.refusedResult(error.status) }
      }
      if (attemptNumber === 1 && isCertainlyNotApplied(error)) {
        await result.cancel?.()
      }
      if (attemptNumber === MAXIMUM_ATTEMPTS || !isUncertainWrite(error)) {
        throw error
      }
      return { status: 'uncertain' }
    }
  }
}
