import type { FormClient } from './form-client.ts'
import { type HttpResponse, NetworkError } from './http-client.ts'
import { numberField, optionalField, textField } from './json-fields.ts'
import { canReadAgain, type RequestOutcome, type RequestRetries } from './request-retries.ts'

export const TOKEN_URL = 'https://accounts.spotify.com/api/token'

export type RefreshOutcome =
  | {
      readonly status: 'refreshed'
      readonly accessToken: string
      readonly lifetimeMilliseconds: number
      readonly refreshToken: string | null
    }
  | { readonly status: 'invalid-grant' }

export class TokenRefreshError extends Error {
  override readonly name = 'TokenRefreshError'
  readonly outcome: RequestOutcome

  constructor(message: string, outcome: RequestOutcome) {
    super(message)
    this.outcome = outcome
  }
}

export function saysInvalidGrant({ status, body }: HttpResponse): boolean {
  return status === 400 && optionalField(body, 'error') === 'invalid_grant'
}

function refreshedTokens(body: unknown): RefreshOutcome {
  const hasNewRefreshToken = optionalField(body, 'refresh_token') !== undefined
  return {
    status: 'refreshed',
    accessToken: textField(body, 'access_token'),
    lifetimeMilliseconds: numberField(body, 'expires_in') * 1000,
    refreshToken: hasNewRefreshToken ? textField(body, 'refresh_token') : null,
  }
}

export class TokenRefresh {
  private readonly formClient: FormClient
  private readonly clientId: string
  private readonly requestRetries: RequestRetries

  constructor(formClient: FormClient, clientId: string, requestRetries: RequestRetries) {
    this.formClient = formClient
    this.clientId = clientId
    this.requestRetries = requestRetries
  }

  async refresh(refreshToken: string): Promise<RefreshOutcome> {
    const form = {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: this.clientId,
    }
    const outcome = await this.requestRetries.send(
      () => this.formClient.post({ url: TOKEN_URL, form }),
      canReadAgain,
    )
    if (outcome instanceof NetworkError) {
      throw new TokenRefreshError('refreshing the access token failed: network error', outcome)
    }
    if (saysInvalidGrant(outcome)) {
      return { status: 'invalid-grant' }
    }
    if (outcome.status !== 200) {
      const message = `refreshing the access token failed with status ${outcome.status}`
      throw new TokenRefreshError(message, outcome)
    }
    return refreshedTokens(outcome.body)
  }
}
