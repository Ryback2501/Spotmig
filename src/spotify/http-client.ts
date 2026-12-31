export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

export interface AccountRequest {
  readonly method: HttpMethod
  readonly url: string
  readonly body?: unknown
}

export interface HttpRequest extends AccountRequest {
  readonly accessToken: string
}

export interface HttpResponse {
  readonly status: number
  readonly body: unknown
  readonly retryAfter?: string
}

export class NetworkError extends Error {
  override readonly name = 'NetworkError'
}

export interface HttpClient {
  send(request: HttpRequest): Promise<HttpResponse>
}

export interface AccountHttpClient {
  send(request: AccountRequest): Promise<HttpResponse>
}
