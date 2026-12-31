import { NetworkError } from '../spotify/http-client.ts'
import { retryAfterMilliseconds, saysQuotaExhausted, saysRateLimit } from '../spotify/rate-limit.ts'
import { type Role, SpotifyRequestError } from '../spotify/spotify-request.ts'

export type JobPause =
  | {
      readonly state: 'paused-rate-limit' | 'quota-exhausted'
      readonly notBefore: number | null
    }
  | { readonly state: 'paused-connection' }
  | { readonly state: 'paused-forbidden'; readonly role: Role }
  | { readonly state: 'paused-error'; readonly status: number }

function refusalPause({ response, role, status }: SpotifyRequestError, now: number): JobPause {
  if (saysRateLimit(response)) {
    const state = saysQuotaExhausted(response) ? 'quota-exhausted' : 'paused-rate-limit'
    const requestedWait = retryAfterMilliseconds(response)
    return { state, notBefore: requestedWait === null ? null : now + requestedWait }
  }
  if (status === 403) {
    return { state: 'paused-forbidden', role }
  }
  return status >= 500 ? { state: 'paused-connection' } : { state: 'paused-error', status }
}

export function jobPause(error: unknown, now: number): JobPause | null {
  if (error instanceof NetworkError) {
    return { state: 'paused-connection' }
  }
  return error instanceof SpotifyRequestError ? refusalPause(error, now) : null
}
