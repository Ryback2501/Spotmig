import type { FormClient, FormRequest } from '../spotify/form-client.ts'
import type { HttpResponse } from '../spotify/http-client.ts'
import type { FakeTokens, RefreshedTokens } from './fake-tokens.ts'

const TOKEN_URL = 'https://accounts.spotify.com/api/token'

function refusal(status: number, error: string): HttpResponse {
  return { status, body: { error } }
}

function tokensResponse({
  accessToken,
  lifetimeSeconds,
  refreshToken,
}: RefreshedTokens): HttpResponse {
  const body = { access_token: accessToken, token_type: 'Bearer', expires_in: lifetimeSeconds }
  return {
    status: 200,
    body: refreshToken === null ? body : { ...body, refresh_token: refreshToken },
  }
}

export class FakeTokenEndpoint implements FormClient {
  private readonly fakeTokens: FakeTokens

  constructor(fakeTokens: FakeTokens) {
    this.fakeTokens = fakeTokens
  }

  post(request: FormRequest): Promise<HttpResponse> {
    return Promise.resolve(this.response(request))
  }

  private response({ url, form }: FormRequest): HttpResponse {
    if (url !== TOKEN_URL) {
      return refusal(404, 'not_found')
    }
    const {
      grant_type: grantType,
      client_id: clientId = '',
      refresh_token: refreshToken = '',
    } = form
    if (clientId === '' || 'client_secret' in form) {
      return refusal(400, 'invalid_client')
    }
    if (grantType !== 'refresh_token') {
      return refusal(400, 'unsupported_grant_type')
    }
    const refreshedTokens = this.fakeTokens.refresh(refreshToken)
    return refreshedTokens === null
      ? refusal(400, 'invalid_grant')
      : tokensResponse(refreshedTokens)
  }
}
