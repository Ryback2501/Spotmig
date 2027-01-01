import { type HttpResponse, NetworkError } from './http-client.ts'
import { saysQuotaExhausted } from './rate-limit.ts'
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
  | 'quota-exhausted'
  | 'spotify-problem'

export type SignInResult = 'signed-in' | SignInFailure

export class SignInError extends Error {
  override readonly name = 'SignInError'
  readonly failure: SignInFailure

  constructor(failure: SignInFailure, message: string) {
    super(message)
    this.failure = failure
  }
}

function refusalFailure(response: HttpResponse): SignInFailure {
  if (response.status === FORBIDDEN_STATUS) {
    return 'account-not-allowed'
  }
  return saysQuotaExhausted(response) ? 'quota-exhausted' : 'spotify-problem'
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
    return refusalFailure(error.response)
  }
  return error instanceof SignInNeededError ? 'spotify-problem' : null
}

export async function signInResult(pendingSignIn: Promise<void>): Promise<SignInResult> {
  try {
    await pendingSignIn
    return 'signed-in'
  } catch (error) {
    const failure = signInFailure(error)
    if (failure === null) {
      throw error
    }
    return failure
  }
}
