import type { Backoff } from '../spotify/backoff.ts'
import type { DestinationClient } from '../spotify/destination-client.ts'
import type { SpotifyRequest } from '../spotify/spotify-request.ts'
import type { UserPause } from '../spotify/user-pause.ts'

export interface WriteResult<Result> {
  confirmed(body: unknown): Result
  found(): Promise<Result | null>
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

  send<Result>(request: SpotifyRequest, result: WriteResult<Result>): Promise<Result> {
    const parts = [this.destinationClient, this.backoff, this.userPause, request, result].length
    return Promise.reject(new Error(`not implemented: a write with ${parts} parts`))
  }
}
