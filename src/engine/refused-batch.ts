import { SpotifyRequestError } from '../spotify/spotify-request.ts'

const PAUSING_STATUSES: readonly number[] = [401, 403, 429]

export function isRefusedBatch(error: unknown): error is SpotifyRequestError {
  return (
    error instanceof SpotifyRequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    !PAUSING_STATUSES.includes(error.status)
  )
}
