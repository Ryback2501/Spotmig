export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

export interface HttpRequest {
  readonly method: HttpMethod
  readonly url: string
  readonly accessToken: string
}

export interface HttpResponse {
  readonly status: number
  readonly body: unknown
}

export interface HttpClient {
  send(request: HttpRequest): Promise<HttpResponse>
}
