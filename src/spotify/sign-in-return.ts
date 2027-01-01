import { SignInError } from './sign-in-failure.ts'

const RETURN_PARAMETERS = ['code', 'state', 'error'] as const

export interface AcceptedReturn {
  readonly code: string
  readonly state: string
}

export type SignInReturn =
  | (AcceptedReturn & { readonly status: 'accepted' })
  | { readonly status: 'refused'; readonly error: string }

export function signInReturn(pageAddress: string): SignInReturn | null {
  const { searchParams } = new URL(pageAddress)
  const error = searchParams.get('error')
  if (error !== null) {
    return { status: 'refused', error }
  }
  const code = searchParams.get('code')
  return code === null ? null : { status: 'accepted', code, state: searchParams.get('state') ?? '' }
}

export function refusedSignInError(error: string): SignInError {
  const failure = error === 'access_denied' ? 'permission-refused' : 'spotify-problem'
  return new SignInError(failure, `Spotify did not complete the sign-in: ${error}`)
}

export function addressWithoutSignIn(pageAddress: string): string {
  const url = new URL(pageAddress)
  for (const parameter of RETURN_PARAMETERS) {
    url.searchParams.delete(parameter)
  }
  return url.href
}
