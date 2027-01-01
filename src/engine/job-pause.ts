import { type HttpResponse, NetworkError } from '../spotify/http-client.ts'
import { retryAfterMilliseconds, saysQuotaExhausted, saysRateLimit } from '../spotify/rate-limit.ts'
import type { RequestOutcome } from '../spotify/request-retries.ts'
import { SignInNeededError } from '../spotify/signed-in-account.ts'
import { type Role, ROLES, SpotifyRequestError } from '../spotify/spotify-request.ts'
import { TokenRefreshError } from '../spotify/token-refresh.ts'
import { PausedByUserError } from '../spotify/user-pause.ts'
import { ChoiceNeededError } from './edited-playlists.ts'
import { StorageError } from './storage-error.ts'

export type JobPause =
  | {
      readonly state: 'paused-rate-limit' | 'quota-exhausted'
      readonly notBefore: number | null
    }
  | { readonly state: 'paused' | 'paused-connection' | 'paused-storage' }
  | { readonly state: 'paused-forbidden'; readonly role: Role }
  | { readonly state: 'sign-in-needed'; readonly roles: readonly Role[] }
  | { readonly state: 'paused-error'; readonly status: number }
  | { readonly state: 'waiting-for-choice'; readonly playlistName: string }

export function combinedRoles(one: readonly Role[], other: readonly Role[]): readonly Role[] {
  return ROLES.filter((role) => one.includes(role) || other.includes(role))
}

function rateLimitPause(response: HttpResponse, now: number): JobPause {
  const state = saysQuotaExhausted(response) ? 'quota-exhausted' : 'paused-rate-limit'
  const requestedWait = retryAfterMilliseconds(response)
  return { state, notBefore: requestedWait === null ? null : now + requestedWait }
}

function outcomePause(outcome: RequestOutcome, now: number): JobPause {
  if (outcome instanceof NetworkError || outcome.status >= 500) {
    return { state: 'paused-connection' }
  }
  return saysRateLimit(outcome)
    ? rateLimitPause(outcome, now)
    : { state: 'paused-error', status: outcome.status }
}

function requestPause({ response, role, status }: SpotifyRequestError, now: number): JobPause {
  if (status === 401) {
    return { state: 'sign-in-needed', roles: [role] }
  }
  return status === 403 ? { state: 'paused-forbidden', role } : outcomePause(response, now)
}

export function jobPause(error: unknown, now: number): JobPause | null {
  if (error instanceof PausedByUserError) {
    return { state: 'paused' }
  }
  if (error instanceof StorageError) {
    return { state: 'paused-storage' }
  }
  if (error instanceof ChoiceNeededError) {
    return { state: 'waiting-for-choice', playlistName: error.playlistName }
  }
  if (error instanceof SignInNeededError) {
    return { state: 'sign-in-needed', roles: [error.role] }
  }
  if (error instanceof SpotifyRequestError) {
    return requestPause(error, now)
  }
  if (error instanceof TokenRefreshError) {
    return outcomePause(error.outcome, now)
  }
  return error instanceof NetworkError ? outcomePause(error, now) : null
}
