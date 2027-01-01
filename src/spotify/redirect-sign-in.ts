import type { Clock } from './clock.ts'
import type { FormClient } from './form-client.ts'
import { numberField, textField } from './json-fields.ts'
import {
  authorizationAddress,
  newSignInAttempt,
  type SignInAttempt,
  type SpotifyApp,
} from './sign-in-attempt.ts'
import type { AcceptedReturn } from './sign-in-return.ts'
import type { Role } from './spotify-request.ts'
import { TOKEN_URL } from './token-refresh.ts'
import type { AccountTokens } from './token-storage.ts'

export interface SignInAttemptStorage {
  value(): SignInAttempt | null
  save(attempt: SignInAttempt): void
  delete(): void
}

interface RedirectSignInDependencies {
  readonly formClient: FormClient
  readonly clock: Clock
  readonly openAddress: (address: string) => void
}

export interface RoleTokens {
  readonly role: Role
  readonly tokens: AccountTokens
}

export class RedirectSignIn {
  private readonly spotifyApp: SpotifyApp
  private readonly attemptStorage: SignInAttemptStorage
  private readonly dependencies: RedirectSignInDependencies

  constructor(
    spotifyApp: SpotifyApp,
    attemptStorage: SignInAttemptStorage,
    dependencies: RedirectSignInDependencies,
  ) {
    this.spotifyApp = spotifyApp
    this.attemptStorage = attemptStorage
    this.dependencies = dependencies
  }

  async start(role: Role): Promise<void> {
    const attempt = newSignInAttempt(role)
    this.attemptStorage.save(attempt)
    this.dependencies.openAddress(await authorizationAddress(this.spotifyApp, attempt))
  }

  async finish({ code, state }: AcceptedReturn): Promise<RoleTokens> {
    const attempt = this.attemptStorage.value()
    if (attempt?.state !== state) {
      throw new Error('this sign-in was not started in this tab')
    }
    this.attemptStorage.delete()
    return { role: attempt.role, tokens: await this.exchangedTokens(code, attempt) }
  }

  private async exchangedTokens(
    code: string,
    { role, codeVerifier }: SignInAttempt,
  ): Promise<AccountTokens> {
    const { formClient, clock } = this.dependencies
    const { clientId, redirectUri } = this.spotifyApp
    const form = {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: codeVerifier,
    }
    const { status, body } = await formClient.post({ url: TOKEN_URL, form })
    if (status !== 200) {
      throw new Error(`exchanging the code of the ${role} account failed with status ${status}`)
    }
    return {
      accessToken: textField(body, 'access_token'),
      expiresAt: clock.now() + numberField(body, 'expires_in') * 1000,
      refreshToken: textField(body, 'refresh_token'),
    }
  }
}
