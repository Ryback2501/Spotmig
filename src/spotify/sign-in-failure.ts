import { NetworkError } from './http-client.ts'
import { SignInNeededError } from './signed-in-account.ts'
import { SpotifyRequestError } from './spotify-request.ts'
import { TokenRefreshError } from './token-refresh.ts'

const FORBIDDEN_STATUS = 403

export type SignInFailure =
  | 'permission-refused'
  | 'code-refused'
  | 'not-started-here'
  | 'account-not-allowed'
  | 'no-connection'
  | 'spotify-problem'

export class SignInError extends Error {
  override readonly name = 'SignInError'
  readonly failure: SignInFailure

  constructor(failure: SignInFailure, message: string) {
    super(message)
    this.failure = failure
  }
}

export function signInFailure(error: unknown): SignInFailure | null {
  if (error instanceof SignInError) {
    return error.failure
  }
  if (error instanceof NetworkError) {
    return 'no-connection'
  }
  if (error instanceof TokenRefreshError) {
    return error.outcome instanceof NetworkError ? 'no-connection' : 'spotify-problem'
  }
  if (error instanceof SpotifyRequestError) {
    return error.status === FORBIDDEN_STATUS ? 'account-not-allowed' : 'spotify-problem'
  }
  return error instanceof SignInNeededError ? 'spotify-problem' : null
}
