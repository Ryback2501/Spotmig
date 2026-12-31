import type { FormClient } from './form-client.ts'
import type { RequestOutcome, RequestRetries } from './request-retries.ts'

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

export class TokenRefresh {
  private readonly formClient: FormClient
  private readonly clientId: string
  private readonly requestRetries: RequestRetries

  constructor(formClient: FormClient, clientId: string, requestRetries: RequestRetries) {
    this.formClient = formClient
    this.clientId = clientId
    this.requestRetries = requestRetries
  }

  refresh(refreshToken: string): Promise<RefreshOutcome> {
    const parts = [this.formClient, this.clientId, this.requestRetries, refreshToken].length
    return Promise.reject(new Error(`not implemented: refreshing a token with ${parts} parts`))
  }
}
