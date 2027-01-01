import { codeChallenge, randomText } from './pkce.ts'
import type { Role } from './spotify-request.ts'

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize'

const SCOPES_BY_ROLE: Readonly<Record<Role, readonly string[]>> = {
  SOURCE: [
    'playlist-read-private',
    'playlist-read-collaborative',
    'user-library-read',
    'user-follow-read',
  ],
  DESTINATION: [
    'playlist-read-private',
    'playlist-read-collaborative',
    'playlist-modify-public',
    'playlist-modify-private',
    'user-library-read',
    'user-library-modify',
    'user-follow-read',
    'user-follow-modify',
  ],
}

export interface SpotifyApp {
  readonly clientId: string
  readonly redirectUri: string
}

export interface SignInAttempt {
  readonly role: Role
  readonly state: string
  readonly codeVerifier: string
}

export function newSignInAttempt(role: Role): SignInAttempt {
  return { role, state: `${role}.${randomText()}`, codeVerifier: randomText() }
}

export async function authorizationAddress(
  { clientId, redirectUri }: SpotifyApp,
  { role, state, codeVerifier }: SignInAttempt,
): Promise<string> {
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: SCOPES_BY_ROLE[role].join(' '),
    state,
    code_challenge_method: 'S256',
    code_challenge: await codeChallenge(codeVerifier),
    show_dialog: 'true',
  })
  return `${AUTHORIZE_URL}?${query.toString()}`
}
